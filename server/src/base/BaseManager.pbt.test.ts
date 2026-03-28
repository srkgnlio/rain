import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import type Database from 'better-sqlite3';
import { BaseManager } from './BaseManager.js';
import { BuildingRepository } from '../db/repositories/BuildingRepository.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { createTestDatabase } from '../db/database.js';

// ─── Constants ───

const BUILDING_IDS = [
  'control_room',
  'warehouse',
  'training_room',
  'alchemy_lab',
  'research_lab',
] as const;

/** Buildings with numeric effects suitable for monotonicity testing */
const NUMERIC_EFFECT_BUILDINGS = [
  'control_room',
  'warehouse',
  'training_room',
  'research_lab',
] as const;

// ─── Generators ───

const buildingIdArb = fc.constantFrom(...BUILDING_IDS);
const numericBuildingIdArb = fc.constantFrom(...NUMERIC_EFFECT_BUILDINGS);
const lingCoinsArb = fc.integer({ min: 0, max: 100_000 });

// ─── Property 19: 建筑升级资源扣除与等级提升 ───
// Feature: rain-city-necropolis, Property 19
// **Validates: Requirements 6.2, 6.3**

describe('Property 19: 建筑升级资源扣除与等级提升', () => {
  let db: Database.Database;
  let buildingRepo: BuildingRepository;
  let playerRepo: PlayerRepository;
  let configManager: ConfigManager;
  let manager: BaseManager;
  const playerId = 'pbt-player-p19';

  beforeEach(() => {
    db = createTestDatabase();
    buildingRepo = new BuildingRepository(db);
    playerRepo = new PlayerRepository(db);

    ConfigManager.resetInstance();
    configManager = ConfigManager.getInstance();
    configManager.load();

    manager = new BaseManager(buildingRepo, playerRepo, configManager);

    // Create user and player
    db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
      playerId, 'pbt_base_user', 'hash'
    );
    db.prepare(
      'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, 0, 100, 0, 0, 1, 1, 0, ?)'
    ).run(playerId, Math.floor(Date.now() / 1000));

    // Initialize all buildings at level 1
    for (const bid of BUILDING_IDS) {
      buildingRepo.create(playerId, bid, 1);
    }
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  it('successful upgrade increases building level by exactly 1 and deducts exact cost', () => {
    fc.assert(
      fc.property(buildingIdArb, lingCoinsArb, (buildingId, extraCoins) => {
        // Reset building to level 1 and give player enough coins
        buildingRepo.updateLevel(playerId, buildingId, 1);

        const buildingConfig = configManager.getBuilding(buildingId)!;
        const nextLevelConfig = buildingConfig.levels['2'];
        if (!nextLevelConfig) return; // skip if no level 2

        const upgradeCost = nextLevelConfig.upgrade_cost.ling_coins;
        const totalCoins = upgradeCost + extraCoins;

        // Set player coins to exactly enough + extra
        playerRepo.update(playerId, { ling_coins: totalCoins });

        const levelBefore = manager.getBuildingLevel(playerId, buildingId);
        const playerBefore = playerRepo.findById(playerId)!;

        manager.upgradeBuilding(playerId, buildingId);

        const levelAfter = manager.getBuildingLevel(playerId, buildingId);
        const playerAfter = playerRepo.findById(playerId)!;

        // Level increases by exactly 1
        expect(levelAfter).toBe(levelBefore + 1);

        // Ling coins decrease by exactly the upgrade cost
        expect(playerAfter.ling_coins).toBe(playerBefore.ling_coins - upgradeCost);
      }),
      { numRuns: 100 },
    );
  });

  it('insufficient resources rejects upgrade with no state changes', () => {
    fc.assert(
      fc.property(buildingIdArb, (buildingId) => {
        // Reset building to level 1
        buildingRepo.updateLevel(playerId, buildingId, 1);

        const buildingConfig = configManager.getBuilding(buildingId)!;
        const nextLevelConfig = buildingConfig.levels['2'];
        if (!nextLevelConfig) return;

        const upgradeCost = nextLevelConfig.upgrade_cost.ling_coins;

        // Set player coins to less than required (if cost > 0, set to cost - 1; if cost == 0, set to -1)
        const insufficientCoins = upgradeCost > 0 ? upgradeCost - 1 : -1;
        playerRepo.update(playerId, { ling_coins: insufficientCoins });

        const levelBefore = manager.getBuildingLevel(playerId, buildingId);
        const playerBefore = playerRepo.findById(playerId)!;

        // Upgrade should be rejected
        expect(() => manager.upgradeBuilding(playerId, buildingId)).toThrow();

        // No state changes
        const levelAfter = manager.getBuildingLevel(playerId, buildingId);
        const playerAfter = playerRepo.findById(playerId)!;

        expect(levelAfter).toBe(levelBefore);
        expect(playerAfter.ling_coins).toBe(playerBefore.ling_coins);
      }),
      { numRuns: 100 },
    );
  });
});

// ─── Property 20: 建筑等级提升效果单调递增 ───
// Feature: rain-city-necropolis, Property 20
// **Validates: Requirements 6.5, 6.6, 6.7, 6.8**

describe('Property 20: 建筑等级提升效果单调递增', () => {
  let configManager: ConfigManager;

  beforeEach(() => {
    ConfigManager.resetInstance();
    configManager = ConfigManager.getInstance();
    configManager.load();
  });

  afterEach(() => {
    ConfigManager.resetInstance();
  });

  /**
   * Extract the numeric effect value from a building at a given level.
   * Returns undefined for alchemy_lab (non-numeric effect).
   */
  function getNumericEffect(buildingId: string, level: number): number | undefined {
    const manager = new BaseManager(
      undefined as unknown as BuildingRepository,
      undefined as unknown as PlayerRepository,
      configManager,
    );
    const effect = manager.getBuildingEffect(buildingId, level);
    switch (effect.type) {
      case 'control_room':
        return effect.erosionRecoveryPerMin;
      case 'warehouse':
        return effect.afkBufferHours;
      case 'training_room':
        return effect.idleExpPerHour;
      case 'research_lab':
        return effect.enhanceMaxLevel;
      default:
        return undefined;
    }
  }

  it('effect value at level N+1 >= effect value at level N for numeric buildings', () => {
    fc.assert(
      fc.property(numericBuildingIdArb, (buildingId) => {
        const buildingConfig = configManager.getBuilding(buildingId)!;
        const levels = Object.keys(buildingConfig.levels)
          .map(Number)
          .sort((a, b) => a - b);

        // Check monotonicity across all consecutive level pairs
        for (let i = 0; i < levels.length - 1; i++) {
          const effectLow = getNumericEffect(buildingId, levels[i]);
          const effectHigh = getNumericEffect(buildingId, levels[i + 1]);

          if (effectLow !== undefined && effectHigh !== undefined) {
            expect(effectHigh).toBeGreaterThanOrEqual(effectLow);
          }
        }
      }),
      { numRuns: 100 },
    );
  });
});
