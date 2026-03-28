import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import type Database from 'better-sqlite3';
import { StageEngine } from './StageEngine.js';
import { ErosionManager } from '../erosion/ErosionManager.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { CharacterRepository } from '../db/repositories/CharacterRepository.js';
import { InventoryRepository } from '../db/repositories/InventoryRepository.js';
import { InventoryService } from '../inventory/InventoryService.js';
import { CharacterManager } from '../character/CharacterManager.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { createTestDatabase } from '../db/database.js';

// ─── Generators ───

/** baseRate: [0, 1] */
const baseRateArb = fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true });

/** playerTotalStats: non-negative integer 0..2000 */
const playerStatsArb = fc.integer({ min: 0, max: 2000 });

/** stageDifficulty: non-negative integer 0..2000 */
const difficultyArb = fc.integer({ min: 0, max: 2000 });

/** rng value: [0, 1) */
const rngArb = fc.double({ min: 0, max: 0.9999, noNaN: true, noDefaultInfinity: true });

// ─── Property 11: 战斗成功率公式与边界 ───
// Feature: rain-city-necropolis, Property 11
// **Validates: Requirements 4.4, 4.5**

describe('Property 11: 战斗成功率公式与边界', () => {
  it('result always in [0, 0.95] for any inputs', () => {
    fc.assert(
      fc.property(
        baseRateArb,
        playerStatsArb,
        difficultyArb,
        (baseRate, stats, difficulty) => {
          const result = StageEngine.calculateSuccessRate(baseRate, stats, difficulty);
          expect(result).toBeGreaterThanOrEqual(0);
          expect(result).toBeLessThanOrEqual(0.95);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('result matches formula: min(0.95, max(0, baseRate + (stats - difficulty) / 100))', () => {
    fc.assert(
      fc.property(
        baseRateArb,
        playerStatsArb,
        difficultyArb,
        (baseRate, stats, difficulty) => {
          const result = StageEngine.calculateSuccessRate(baseRate, stats, difficulty);
          const expected = Math.min(0.95, Math.max(0, baseRate + (stats - difficulty) / 100));
          expect(result).toBeCloseTo(expected, 10);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('higher stats always produce equal or higher success rate', () => {
    fc.assert(
      fc.property(
        baseRateArb,
        playerStatsArb,
        difficultyArb,
        fc.integer({ min: 0, max: 500 }), // bonus stats
        (baseRate, stats, difficulty, bonus) => {
          const rateLow = StageEngine.calculateSuccessRate(baseRate, stats, difficulty);
          const rateHigh = StageEngine.calculateSuccessRate(baseRate, stats + bonus, difficulty);
          expect(rateHigh).toBeGreaterThanOrEqual(rateLow - 1e-10);
        },
      ),
      { numRuns: 200 },
    );
  });
});


// ─── Property 12: 挑战结果与关卡推进一致性 ───
// Feature: rain-city-necropolis, Property 12
// **Validates: Requirements 4.2, 4.6, 4.8**

describe('Property 12: 挑战结果与关卡推进一致性', () => {
  let db: Database.Database;
  let playerRepo: PlayerRepository;
  let characterRepo: CharacterRepository;
  let inventoryRepo: InventoryRepository;
  let inventoryService: InventoryService;
  let configManager: ConfigManager;
  let erosionManager: ErosionManager;
  let characterManager: CharacterManager;
  let engine: StageEngine;
  const playerId = 'pbt-player-p12';

  beforeEach(() => {
    db = createTestDatabase();
    playerRepo = new PlayerRepository(db);
    characterRepo = new CharacterRepository(db);
    inventoryRepo = new InventoryRepository(db);
    inventoryService = new InventoryService(inventoryRepo);

    ConfigManager.resetInstance();
    configManager = ConfigManager.getInstance();
    configManager.load();

    erosionManager = new ErosionManager(playerRepo, configManager);
    characterManager = new CharacterManager(
      characterRepo, playerRepo, configManager, erosionManager, inventoryService,
    );
    engine = new StageEngine(
      playerRepo, characterRepo, configManager, erosionManager, inventoryService, characterManager,
    );

    // Create user and player with safe erosion
    db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
      playerId, 'pbt_stage_user', 'hash',
    );
    db.prepare(
      'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(playerId, 0, 100, 0, 0, 1, 1, 1, Math.floor(Date.now() / 1000));

    // Give the player a character
    characterRepo.create(playerId, 'char_1001');
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  it('success (rng < successRate) advances stage by 1', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 40 }), // keep erosion in safe tier (< 50%)
        async (initialErosion) => {
          // Reset player state for each run
          playerRepo.update(playerId, {
            erosion: initialErosion,
            current_chapter: 1,
            current_stage: 1,
          });

          const stageBefore = playerRepo.findById(playerId)!.current_stage;

          // Use rng=0 to guarantee success (below any positive success rate)
          const result = await engine.challenge(playerId, () => 0.0);

          if (result.success) {
            const stageAfter = playerRepo.findById(playerId)!.current_stage;
            expect(stageAfter).toBeGreaterThan(stageBefore);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('when rng < successRate → success=true and stage advances; when rng >= successRate → success=false and stage unchanged', async () => {
    // Test with guaranteed success
    playerRepo.update(playerId, { erosion: 0, current_chapter: 1, current_stage: 1 });
    const stageBefore = playerRepo.findById(playerId)!.current_stage;

    const successResult = await engine.challenge(playerId, () => 0.0);
    expect(successResult.success).toBe(true);

    const afterSuccess = playerRepo.findById(playerId)!;
    expect(afterSuccess.current_stage).toBe(stageBefore + 1);

    // Reset for failure test
    playerRepo.update(playerId, { erosion: 0, current_chapter: 1, current_stage: 1 });
    const stageBeforeFail = playerRepo.findById(playerId)!.current_stage;

    const failResult = await engine.challenge(playerId, () => 0.99);
    expect(failResult.success).toBe(false);

    const afterFail = playerRepo.findById(playerId)!;
    expect(afterFail.current_stage).toBe(stageBeforeFail);
  });

  it('erosion always increases by 1 regardless of outcome', async () => {
    await fc.assert(
      fc.asyncProperty(
        rngArb,
        fc.integer({ min: 0, max: 40 }), // safe erosion tier
        async (rngVal, initialErosion) => {
          playerRepo.update(playerId, {
            erosion: initialErosion,
            current_chapter: 1,
            current_stage: 1,
          });

          const erosionBefore = playerRepo.findById(playerId)!.erosion;

          await engine.challenge(playerId, () => rngVal);

          const erosionAfter = playerRepo.findById(playerId)!.erosion;
          expect(erosionAfter).toBe(erosionBefore + 1);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('success advances stage, failure keeps stage unchanged', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 30 }), // safe erosion
        async (initialErosion) => {
          // Test success case
          playerRepo.update(playerId, {
            erosion: initialErosion,
            current_chapter: 1,
            current_stage: 1,
          });
          const stageBefore = playerRepo.findById(playerId)!.current_stage;

          const successResult = await engine.challenge(playerId, () => 0.0);
          if (successResult.success) {
            const afterSuccess = playerRepo.findById(playerId)!;
            expect(afterSuccess.current_stage).toBeGreaterThan(stageBefore);
          }

          // Test failure case
          playerRepo.update(playerId, {
            erosion: initialErosion,
            current_chapter: 1,
            current_stage: 1,
          });
          const stageBeforeFail = playerRepo.findById(playerId)!.current_stage;

          const failResult = await engine.challenge(playerId, () => 0.99);
          if (!failResult.success) {
            const afterFail = playerRepo.findById(playerId)!;
            expect(afterFail.current_stage).toBe(stageBeforeFail);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});


// ─── Property 13: 侵蚀过高时拒绝挑战 ───
// Feature: rain-city-necropolis, Property 13
// **Validates: Requirements 4.3**

describe('Property 13: 侵蚀过高时拒绝挑战', () => {
  let db: Database.Database;
  let playerRepo: PlayerRepository;
  let characterRepo: CharacterRepository;
  let inventoryRepo: InventoryRepository;
  let inventoryService: InventoryService;
  let configManager: ConfigManager;
  let erosionManager: ErosionManager;
  let characterManager: CharacterManager;
  let engine: StageEngine;
  const playerId = 'pbt-player-p13';

  beforeEach(() => {
    db = createTestDatabase();
    playerRepo = new PlayerRepository(db);
    characterRepo = new CharacterRepository(db);
    inventoryRepo = new InventoryRepository(db);
    inventoryService = new InventoryService(inventoryRepo);

    ConfigManager.resetInstance();
    configManager = ConfigManager.getInstance();
    configManager.load();

    erosionManager = new ErosionManager(playerRepo, configManager);
    characterManager = new CharacterManager(
      characterRepo, playerRepo, configManager, erosionManager, inventoryService,
    );
    engine = new StageEngine(
      playerRepo, characterRepo, configManager, erosionManager, inventoryService, characterManager,
    );

    // Create user and player
    db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
      playerId, 'pbt_stage_user_13', 'hash',
    );
    db.prepare(
      'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(playerId, 0, 100, 0, 0, 1, 1, 1, Math.floor(Date.now() / 1000));

    characterRepo.create(playerId, 'char_1001');
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  it('challenge throws when erosion is in entangled tier (70-89%)', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 10, max: 500 }), // maxErosion
        fc.double({ min: 0.70, max: 0.899, noNaN: true, noDefaultInfinity: true }), // erosion fraction in entangled range
        async (maxErosion, fraction) => {
          const erosion = Math.max(1, Math.floor(maxErosion * fraction));
          // Verify we're actually in entangled tier
          const tier = ErosionManager.getTier(erosion, maxErosion);
          if (tier !== 'entangled') return; // skip if rounding pushed us out

          playerRepo.update(playerId, {
            erosion,
            max_erosion: maxErosion,
            current_chapter: 1,
            current_stage: 1,
          });

          const playerBefore = playerRepo.findById(playerId)!;
          const erosionBefore = playerBefore.erosion;
          const stageBefore = playerBefore.current_stage;

          await expect(
            engine.challenge(playerId, () => 0.0),
          ).rejects.toThrow('Erosion too high to fight');

          // Verify no state changes
          const playerAfter = playerRepo.findById(playerId)!;
          expect(playerAfter.erosion).toBe(erosionBefore);
          expect(playerAfter.current_stage).toBe(stageBefore);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('challenge throws when erosion is in soul_shatter tier (90-100%)', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 10, max: 500 }), // maxErosion
        async (maxErosion) => {
          // Set erosion to soul_shatter tier: >= 90%
          const erosion = Math.ceil(maxErosion * 0.9);

          playerRepo.update(playerId, {
            erosion,
            max_erosion: maxErosion,
            current_chapter: 1,
            current_stage: 1,
          });

          const playerBefore = playerRepo.findById(playerId)!;
          const erosionBefore = playerBefore.erosion;
          const stageBefore = playerBefore.current_stage;

          await expect(
            engine.challenge(playerId, () => 0.0),
          ).rejects.toThrow('Erosion too high to fight');

          // Verify no state changes
          const playerAfter = playerRepo.findById(playerId)!;
          expect(playerAfter.erosion).toBe(erosionBefore);
          expect(playerAfter.current_stage).toBe(stageBefore);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('challenge is allowed in safe and danger tiers but rejected in entangled and soul_shatter', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 20, max: 200 }), // maxErosion (min 20 to have meaningful tiers)
        fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }), // erosion fraction
        async (maxErosion, fraction) => {
          const erosion = Math.floor(fraction * maxErosion);
          const tier = ErosionManager.getTier(erosion, maxErosion);

          playerRepo.update(playerId, {
            erosion,
            max_erosion: maxErosion,
            current_chapter: 1,
            current_stage: 1,
          });

          if (tier === 'entangled' || tier === 'soul_shatter') {
            await expect(
              engine.challenge(playerId, () => 0.0),
            ).rejects.toThrow('Erosion too high to fight');

            // Verify no state changes
            const playerAfter = playerRepo.findById(playerId)!;
            expect(playerAfter.erosion).toBe(erosion);
            expect(playerAfter.current_stage).toBe(1);
          } else {
            // safe or danger: should succeed without throwing
            const result = await engine.challenge(playerId, () => 0.0);
            expect(result.erosionAdded).toBe(1);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
