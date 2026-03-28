import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import type Database from 'better-sqlite3';
import { CharacterManager } from './CharacterManager.js';
import { CharacterRepository } from '../db/repositories/CharacterRepository.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { ErosionManager } from '../erosion/ErosionManager.js';
import { InventoryService } from '../inventory/InventoryService.js';
import { InventoryRepository } from '../db/repositories/InventoryRepository.js';
import { createTestDatabase } from '../db/database.js';
import type { BreakthroughStage } from '@shared/types.js';

// ─── Constants ───

const RARITIES = ['R', 'SR', 'SSR', 'UR'] as const;
const STAGES: BreakthroughStage[] = ['fanqu', 'tongan', 'immortal'];
const LEVEL_CAPS: Record<BreakthroughStage, number> = {
  fanqu: 40,
  tongan: 60,
  immortal: 100,
};

// ─── Generators ───

/** Generate a valid level for a given breakthrough stage (1..cap-1 so levelUp is possible) */
const levelForStageArb = (stage: BreakthroughStage) =>
  fc.integer({ min: 1, max: LEVEL_CAPS[stage] - 1 });

/** Generate a breakthrough stage that is NOT immortal (so breakthrough is possible) */
const breakthroughableStageArb = fc.constantFrom<BreakthroughStage>('fanqu', 'tongan');

/** Generate extra resources on top of what's needed */
const extraResourceArb = fc.integer({ min: 0, max: 50_000 });

// ─── Property 21: 角色升级与突破资源验证 ───
// Feature: rain-city-necropolis, Property 21
// **Validates: Requirements 7.4, 7.5, 7.6, 7.9**

describe('Property 21: 角色升级与突破资源验证', () => {
  let db: Database.Database;
  let characterRepo: CharacterRepository;
  let playerRepo: PlayerRepository;
  let configManager: ConfigManager;
  let erosionManager: ErosionManager;
  let inventoryService: InventoryService;
  let manager: CharacterManager;
  const playerId = 'pbt-char-p21';

  beforeEach(() => {
    db = createTestDatabase();
    characterRepo = new CharacterRepository(db);
    playerRepo = new PlayerRepository(db);
    const inventoryRepo = new InventoryRepository(db);
    inventoryService = new InventoryService(inventoryRepo);

    ConfigManager.resetInstance();
    configManager = ConfigManager.getInstance();
    configManager.load();

    erosionManager = new ErosionManager(playerRepo, configManager);
    manager = new CharacterManager(
      characterRepo, playerRepo, configManager, erosionManager, inventoryService,
    );

    // Create user and player
    db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
      playerId, 'pbt_char_user', 'hash',
    );
    db.prepare(
      `INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan,
       current_chapter, current_stage, highest_chapter, last_claim_ts)
       VALUES (?, 0, 100, 0, 0, 1, 1, 0, ?)`,
    ).run(playerId, Math.floor(Date.now() / 1000));
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  // ─── 21a: levelUp deducts exactly the correct yi_gan and ling_coins ───

  it('levelUp with sufficient resources deducts exact cost and increments level by 1', () => {
    fc.assert(
      fc.property(
        fc.constantFrom<BreakthroughStage>(...STAGES),
        extraResourceArb,
        (stage, extraCoins) => {
          // Create a fresh character at level 1 in the given stage
          const char = characterRepo.create(playerId, 'char_1001');
          const level = 1;
          characterRepo.updateLevel(char.id, level);
          if (stage !== 'fanqu') {
            characterRepo.updateBreakthroughStage(char.id, stage, stage === 'tongan');
          }

          // Calculate expected cost
          const template = configManager.getCharacter('char_1001')!;
          const progression = configManager.getCharacterProgression();
          const rarity = template.rarity as 'R' | 'SR' | 'SSR' | 'UR';
          const costConfig = progression.level_up_costs[rarity]!;
          const expectedYiGan = costConfig.yi_gan_base + costConfig.yi_gan_per_level * level;
          const expectedLingCoin = costConfig.ling_coin_base + costConfig.ling_coin_per_level * level;

          // Give player exactly enough + extra
          const totalYiGan = expectedYiGan + extraCoins;
          const totalLingCoin = expectedLingCoin + extraCoins;
          playerRepo.update(playerId, { yi_gan: totalYiGan, ling_coins: totalLingCoin });

          const playerBefore = playerRepo.findById(playerId)!;
          manager.levelUp(playerId, char.id);
          const playerAfter = playerRepo.findById(playerId)!;
          const charAfter = characterRepo.findById(char.id)!;

          // Level incremented by exactly 1
          expect(charAfter.level).toBe(level + 1);
          // Resources deducted by exact cost
          expect(playerAfter.yi_gan).toBe(playerBefore.yi_gan - expectedYiGan);
          expect(playerAfter.ling_coins).toBe(playerBefore.ling_coins - expectedLingCoin);

          // Cleanup: remove character for next iteration
          db.prepare('DELETE FROM player_characters WHERE id = ?').run(char.id);
        },
      ),
      { numRuns: 100 },
    );
  });

  // ─── 21b: levelUp with insufficient resources is rejected with no state changes ───

  it('levelUp with insufficient resources is rejected with no state changes', () => {
    fc.assert(
      fc.property(
        fc.constantFrom<BreakthroughStage>(...STAGES),
        fc.boolean(),
        (stage, insufficientYiGan) => {
          const char = characterRepo.create(playerId, 'char_1001');
          const level = 1;
          characterRepo.updateLevel(char.id, level);
          if (stage !== 'fanqu') {
            characterRepo.updateBreakthroughStage(char.id, stage, stage === 'tongan');
          }

          const template = configManager.getCharacter('char_1001')!;
          const progression = configManager.getCharacterProgression();
          const rarity = template.rarity as 'R' | 'SR' | 'SSR' | 'UR';
          const costConfig = progression.level_up_costs[rarity]!;
          const yiGanCost = costConfig.yi_gan_base + costConfig.yi_gan_per_level * level;
          const lingCoinCost = costConfig.ling_coin_base + costConfig.ling_coin_per_level * level;

          // Make one resource insufficient (if both costs are 0, skip)
          if (yiGanCost === 0 && lingCoinCost === 0) {
            db.prepare('DELETE FROM player_characters WHERE id = ?').run(char.id);
            return; // can't test insufficient when cost is 0
          }

          if (insufficientYiGan && yiGanCost > 0) {
            playerRepo.update(playerId, { yi_gan: yiGanCost - 1, ling_coins: lingCoinCost + 1000 });
          } else if (lingCoinCost > 0) {
            playerRepo.update(playerId, { yi_gan: yiGanCost + 1000, ling_coins: lingCoinCost - 1 });
          } else {
            // Only yi_gan cost matters
            playerRepo.update(playerId, { yi_gan: yiGanCost - 1, ling_coins: 1000 });
          }

          const playerBefore = playerRepo.findById(playerId)!;
          const charBefore = characterRepo.findById(char.id)!;

          expect(() => manager.levelUp(playerId, char.id)).toThrow();

          const playerAfter = playerRepo.findById(playerId)!;
          const charAfter = characterRepo.findById(char.id)!;

          // No state changes
          expect(charAfter.level).toBe(charBefore.level);
          expect(playerAfter.yi_gan).toBe(playerBefore.yi_gan);
          expect(playerAfter.ling_coins).toBe(playerBefore.ling_coins);

          db.prepare('DELETE FROM player_characters WHERE id = ?').run(char.id);
        },
      ),
      { numRuns: 100 },
    );
  });

  // ─── 21c: breakthrough deducts correct materials ───

  it('breakthrough deducts correct ling_coins and items', async () => {
    await fc.assert(
      fc.asyncProperty(
        breakthroughableStageArb,
        extraResourceArb,
        async (stage, extraCoins) => {
          const char = characterRepo.create(playerId, 'char_1001');
          const progression = configManager.getCharacterProgression();

          const costKey = stage === 'fanqu' ? 'to_tongan' : 'to_immortal';
          const requiredLevel = progression.breakthrough_costs[costKey].required_level;
          const costs = progression.breakthrough_costs[costKey].cost;

          characterRepo.updateLevel(char.id, requiredLevel);
          if (stage !== 'fanqu') {
            characterRepo.updateBreakthroughStage(char.id, stage, true);
          }

          // Give player enough ling_coins
          const lingCoinCost = costs.ling_coins ?? 0;
          playerRepo.update(playerId, { ling_coins: lingCoinCost + extraCoins, yi_gan: 100000 });

          // Add required items
          const itemCosts: Array<[string, number]> = [];
          for (const [itemId, qty] of Object.entries(costs)) {
            if (itemId === 'ling_coins') continue;
            if (qty > 0) {
              inventoryService.addItem(playerId, itemId, qty + extraCoins);
              itemCosts.push([itemId, qty]);
            }
          }

          const playerBefore = playerRepo.findById(playerId)!;
          const itemsBefore = itemCosts.map(([id]) => inventoryService.getItemQuantity(playerId, id));

          await manager.breakthrough(playerId, char.id);

          const playerAfter = playerRepo.findById(playerId)!;
          const charAfter = characterRepo.findById(char.id)!;

          // Stage advanced
          const expectedNextStage = stage === 'fanqu' ? 'tongan' : 'immortal';
          expect(charAfter.breakthrough_stage).toBe(expectedNextStage);

          // Ling coins deducted exactly
          expect(playerAfter.ling_coins).toBe(playerBefore.ling_coins - lingCoinCost);

          // Items deducted exactly
          itemCosts.forEach(([itemId, qty], i) => {
            const after = inventoryService.getItemQuantity(playerId, itemId);
            expect(after).toBe(itemsBefore[i] - qty);
          });

          // Cleanup
          db.prepare('DELETE FROM player_characters WHERE id = ?').run(char.id);
          db.prepare('DELETE FROM player_inventory WHERE player_id = ?').run(playerId);
        },
      ),
      { numRuns: 100 },
    );
  });
});


// ─── Property 22: 突破阶段等级上限正确 ───
// Feature: rain-city-necropolis, Property 22
// **Validates: Requirements 7.3**

describe('Property 22: 突破阶段等级上限正确', () => {
  let db: Database.Database;
  let characterRepo: CharacterRepository;
  let playerRepo: PlayerRepository;
  let configManager: ConfigManager;
  let erosionManager: ErosionManager;
  let inventoryService: InventoryService;
  let manager: CharacterManager;
  const playerId = 'pbt-char-p22';

  beforeEach(() => {
    db = createTestDatabase();
    characterRepo = new CharacterRepository(db);
    playerRepo = new PlayerRepository(db);
    const inventoryRepo = new InventoryRepository(db);
    inventoryService = new InventoryService(inventoryRepo);

    ConfigManager.resetInstance();
    configManager = ConfigManager.getInstance();
    configManager.load();

    erosionManager = new ErosionManager(playerRepo, configManager);
    manager = new CharacterManager(
      characterRepo, playerRepo, configManager, erosionManager, inventoryService,
    );

    // Create user and player with plenty of resources
    db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
      playerId, 'pbt_char_user22', 'hash',
    );
    db.prepare(
      `INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan,
       current_chapter, current_stage, highest_chapter, last_claim_ts)
       VALUES (?, 0, 100, 999999, 999999, 1, 1, 0, ?)`,
    ).run(playerId, Math.floor(Date.now() / 1000));
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  // ─── 22a: level caps match fanqu=40, tongan=60, immortal=100 ───

  it('config level caps are fanqu=40, tongan=60, immortal=100', () => {
    fc.assert(
      fc.property(
        fc.constantFrom<BreakthroughStage>(...STAGES),
        (stage) => {
          const progression = configManager.getCharacterProgression();
          const cap = progression.level_caps[stage];
          expect(cap).toBe(LEVEL_CAPS[stage]);
        },
      ),
      { numRuns: 100 },
    );
  });

  // ─── 22b: levelUp at the cap is rejected ───

  it('levelUp at the stage cap is rejected with no state changes', () => {
    fc.assert(
      fc.property(
        fc.constantFrom<BreakthroughStage>(...STAGES),
        (stage) => {
          const char = characterRepo.create(playerId, 'char_1001');
          const cap = LEVEL_CAPS[stage];
          characterRepo.updateLevel(char.id, cap);
          if (stage !== 'fanqu') {
            characterRepo.updateBreakthroughStage(char.id, stage, stage === 'tongan');
          }

          // Give plenty of resources
          playerRepo.update(playerId, { yi_gan: 999999, ling_coins: 999999 });

          const charBefore = characterRepo.findById(char.id)!;
          const playerBefore = playerRepo.findById(playerId)!;

          expect(() => manager.levelUp(playerId, char.id)).toThrow('level cap');

          const charAfter = characterRepo.findById(char.id)!;
          const playerAfter = playerRepo.findById(playerId)!;

          // No state changes
          expect(charAfter.level).toBe(charBefore.level);
          expect(playerAfter.yi_gan).toBe(playerBefore.yi_gan);
          expect(playerAfter.ling_coins).toBe(playerBefore.ling_coins);

          db.prepare('DELETE FROM player_characters WHERE id = ?').run(char.id);
        },
      ),
      { numRuns: 100 },
    );
  });

  // ─── 22c: after breakthrough, the new cap is correctly applied ───

  it('after breakthrough, levelUp is allowed up to the new cap', async () => {
    await fc.assert(
      fc.asyncProperty(
        breakthroughableStageArb,
        async (stage) => {
          const char = characterRepo.create(playerId, 'char_1001');
          const progression = configManager.getCharacterProgression();

          const costKey = stage === 'fanqu' ? 'to_tongan' : 'to_immortal';
          const requiredLevel = progression.breakthrough_costs[costKey].required_level;
          const costs = progression.breakthrough_costs[costKey].cost;

          characterRepo.updateLevel(char.id, requiredLevel);
          if (stage !== 'fanqu') {
            characterRepo.updateBreakthroughStage(char.id, stage, true);
          }

          // Give resources for breakthrough
          const lingCoinCost = costs.ling_coins ?? 0;
          playerRepo.update(playerId, { ling_coins: lingCoinCost + 999999, yi_gan: 999999 });
          for (const [itemId, qty] of Object.entries(costs)) {
            if (itemId === 'ling_coins') continue;
            if (qty > 0) {
              inventoryService.addItem(playerId, itemId, qty);
            }
          }

          // Perform breakthrough
          await manager.breakthrough(playerId, char.id);

          const charAfterBT = characterRepo.findById(char.id)!;
          const nextStage = stage === 'fanqu' ? 'tongan' : 'immortal';
          expect(charAfterBT.breakthrough_stage).toBe(nextStage);

          // Now levelUp should succeed (we're at old cap, new cap is higher)
          playerRepo.update(playerId, { yi_gan: 999999, ling_coins: 999999 });
          manager.levelUp(playerId, char.id);

          const charAfterLvl = characterRepo.findById(char.id)!;
          expect(charAfterLvl.level).toBe(requiredLevel + 1);

          // Set to new cap and verify levelUp is rejected
          const newCap = LEVEL_CAPS[nextStage];
          characterRepo.updateLevel(char.id, newCap);
          playerRepo.update(playerId, { yi_gan: 999999, ling_coins: 999999 });

          expect(() => manager.levelUp(playerId, char.id)).toThrow('level cap');

          // Cleanup
          db.prepare('DELETE FROM player_characters WHERE id = ?').run(char.id);
          db.prepare('DELETE FROM player_inventory WHERE player_id = ?').run(playerId);
        },
      ),
      { numRuns: 100 },
    );
  });
});
