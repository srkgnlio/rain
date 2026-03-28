import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { CharacterManager } from './CharacterManager.js';
import { CharacterRepository } from '../db/repositories/CharacterRepository.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { ErosionManager } from '../erosion/ErosionManager.js';
import { InventoryService } from '../inventory/InventoryService.js';
import { InventoryRepository } from '../db/repositories/InventoryRepository.js';
import { createTestDatabase } from '../db/database.js';
import type Database from 'better-sqlite3';

describe('CharacterManager', () => {
  let db: Database.Database;
  let characterRepo: CharacterRepository;
  let playerRepo: PlayerRepository;
  let configManager: ConfigManager;
  let erosionManager: ErosionManager;
  let inventoryService: InventoryService;
  let manager: CharacterManager;
  const playerId = 'test-player-1';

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

    // Create user and player with resources
    db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
      playerId, 'testuser', 'hash',
    );
    db.prepare(
      `INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan,
       current_chapter, current_stage, highest_chapter, last_claim_ts)
       VALUES (?, 0, 100, 100000, 100000, 1, 1, 0, ?)`,
    ).run(playerId, Math.floor(Date.now() / 1000));
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  // ─── getCharacterStats ───

  describe('getCharacterStats', () => {
    it('calculates stats as base + level * growth', () => {
      const template = configManager.getCharacter('char_1001')!;
      const level = 10;
      const stats = manager.getCharacterStats('char_1001', level);

      expect(stats.hp).toBe(template.base_hp + level * template.growth_hp);
      expect(stats.atk).toBe(template.base_atk + level * template.growth_atk);
      expect(stats.def).toBe(template.base_def + level * template.growth_def);
    });

    it('returns base stats at level 0', () => {
      const template = configManager.getCharacter('char_1001')!;
      const stats = manager.getCharacterStats('char_1001', 0);

      expect(stats.hp).toBe(template.base_hp);
      expect(stats.atk).toBe(template.base_atk);
      expect(stats.def).toBe(template.base_def);
    });

    it('throws for unknown character template', () => {
      expect(() => manager.getCharacterStats('nonexistent', 1)).toThrow(
        'Unknown character template',
      );
    });
  });

  // ─── getEffectiveStats ───

  describe('getEffectiveStats', () => {
    it('returns full stats when erosion is in safe tier', () => {
      const base = manager.getCharacterStats('char_1001', 10);
      const effective = manager.getEffectiveStats('char_1001', 10, 0, 100);

      // safe tier multiplier = 1.0
      expect(effective.hp).toBe(base.hp);
      expect(effective.atk).toBe(base.atk);
      expect(effective.def).toBe(base.def);
    });

    it('applies 0.9 multiplier in danger tier', () => {
      const base = manager.getCharacterStats('char_1001', 10);
      const effective = manager.getEffectiveStats('char_1001', 10, 50, 100);

      expect(effective.hp).toBeCloseTo(base.hp * 0.9);
      expect(effective.atk).toBeCloseTo(base.atk * 0.9);
      expect(effective.def).toBeCloseTo(base.def * 0.9);
    });

    it('applies 0.5 multiplier in soul_shatter tier', () => {
      const base = manager.getCharacterStats('char_1001', 10);
      const effective = manager.getEffectiveStats('char_1001', 10, 95, 100);

      expect(effective.hp).toBeCloseTo(base.hp * 0.5);
      expect(effective.atk).toBeCloseTo(base.atk * 0.5);
      expect(effective.def).toBeCloseTo(base.def * 0.5);
    });
  });

  // ─── levelUp ───

  describe('levelUp', () => {
    it('increments character level by 1', () => {
      const char = characterRepo.create(playerId, 'char_1001');
      manager.levelUp(playerId, char.id);

      const updated = characterRepo.findById(char.id)!;
      expect(updated.level).toBe(2);
    });

    it('deducts yi_gan and ling_coins from player', () => {
      const char = characterRepo.create(playerId, 'char_1001');
      const template = configManager.getCharacter('char_1001')!;
      const progression = configManager.getCharacterProgression();
      const costConfig = progression.level_up_costs[template.rarity as 'R' | 'SR' | 'SSR' | 'UR']!;
      const expectedYiGan = costConfig.yi_gan_base + costConfig.yi_gan_per_level * char.level;
      const expectedLingCoin = costConfig.ling_coin_base + costConfig.ling_coin_per_level * char.level;

      const playerBefore = playerRepo.findById(playerId)!;
      manager.levelUp(playerId, char.id);
      const playerAfter = playerRepo.findById(playerId)!;

      expect(playerAfter.yi_gan).toBe(playerBefore.yi_gan - expectedYiGan);
      expect(playerAfter.ling_coins).toBe(playerBefore.ling_coins - expectedLingCoin);
    });

    it('throws when yi_gan is insufficient', () => {
      const char = characterRepo.create(playerId, 'char_1001');
      playerRepo.update(playerId, { yi_gan: 0, ling_coins: 100000 });

      const progression = configManager.getCharacterProgression();
      const template = configManager.getCharacter('char_1001')!;
      const costConfig = progression.level_up_costs[template.rarity as 'R' | 'SR' | 'SSR' | 'UR']!;
      const yiGanCost = costConfig.yi_gan_base + costConfig.yi_gan_per_level * 1;

      if (yiGanCost > 0) {
        expect(() => manager.levelUp(playerId, char.id)).toThrow('Insufficient yi_gan');
      }
    });

    it('throws when ling_coins is insufficient', () => {
      const char = characterRepo.create(playerId, 'char_1001');
      playerRepo.update(playerId, { ling_coins: 0, yi_gan: 100000 });

      const progression = configManager.getCharacterProgression();
      const template = configManager.getCharacter('char_1001')!;
      const costConfig = progression.level_up_costs[template.rarity as 'R' | 'SR' | 'SSR' | 'UR']!;
      const lingCoinCost = costConfig.ling_coin_base + costConfig.ling_coin_per_level * 1;

      if (lingCoinCost > 0) {
        expect(() => manager.levelUp(playerId, char.id)).toThrow('Insufficient ling_coins');
      }
    });

    it('throws when character is at level cap for current stage', () => {
      const char = characterRepo.create(playerId, 'char_1001');
      // fanqu cap = 40
      characterRepo.updateLevel(char.id, 40);

      expect(() => manager.levelUp(playerId, char.id)).toThrow('level cap');
    });

    it('throws for non-existent character', () => {
      expect(() => manager.levelUp(playerId, 'nonexistent')).toThrow('Character not found');
    });

    it('throws when character does not belong to player', () => {
      // Create another player
      db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
        'other-player', 'other', 'hash',
      );
      db.prepare(
        `INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan,
         current_chapter, current_stage, highest_chapter, last_claim_ts)
         VALUES (?, 0, 100, 100000, 100000, 1, 1, 0, ?)`,
      ).run('other-player', Math.floor(Date.now() / 1000));

      const char = characterRepo.create('other-player', 'char_1001');
      expect(() => manager.levelUp(playerId, char.id)).toThrow('does not belong');
    });

    it('allows leveling after breakthrough raises cap', () => {
      const char = characterRepo.create(playerId, 'char_1001');
      characterRepo.updateLevel(char.id, 40);
      characterRepo.updateBreakthroughStage(char.id, 'tongan', true);

      // Should not throw since tongan cap is 60
      manager.levelUp(playerId, char.id);
      const updated = characterRepo.findById(char.id)!;
      expect(updated.level).toBe(41);
    });
  });

  // ─── breakthrough ───

  describe('breakthrough', () => {
    it('advances from fanqu to tongan when at level cap with materials', async () => {
      const char = characterRepo.create(playerId, 'char_1001');
      characterRepo.updateLevel(char.id, 40);

      // Add breakthrough materials
      const progression = configManager.getCharacterProgression();
      const costs = progression.breakthrough_costs.to_tongan.cost;
      for (const [itemId, qty] of Object.entries(costs)) {
        if (itemId !== 'ling_coins' && qty > 0) {
          inventoryService.addItem(playerId, itemId, qty);
        }
      }

      await manager.breakthrough(playerId, char.id);

      const updated = characterRepo.findById(char.id)!;
      expect(updated.breakthrough_stage).toBe('tongan');
    });

    it('advances from tongan to immortal when at level cap with materials', async () => {
      const char = characterRepo.create(playerId, 'char_1001');
      characterRepo.updateLevel(char.id, 60);
      characterRepo.updateBreakthroughStage(char.id, 'tongan', true);

      // Add breakthrough materials
      const progression = configManager.getCharacterProgression();
      const costs = progression.breakthrough_costs.to_immortal.cost;
      for (const [itemId, qty] of Object.entries(costs)) {
        if (itemId !== 'ling_coins' && qty > 0) {
          inventoryService.addItem(playerId, itemId, qty);
        }
      }

      await manager.breakthrough(playerId, char.id);

      const updated = characterRepo.findById(char.id)!;
      expect(updated.breakthrough_stage).toBe('immortal');
    });

    it('throws when already at immortal stage', async () => {
      const char = characterRepo.create(playerId, 'char_1001');
      characterRepo.updateLevel(char.id, 100);
      characterRepo.updateBreakthroughStage(char.id, 'immortal', true);

      await expect(manager.breakthrough(playerId, char.id)).rejects.toThrow(
        'already at max breakthrough stage',
      );
    });

    it('throws when character level is below required level', async () => {
      const char = characterRepo.create(playerId, 'char_1001');
      // Level 1, needs 40 for fanqu→tongan

      await expect(manager.breakthrough(playerId, char.id)).rejects.toThrow(
        'must be level',
      );
    });

    it('throws when breakthrough materials are insufficient', async () => {
      const char = characterRepo.create(playerId, 'char_1001');
      characterRepo.updateLevel(char.id, 40);

      // Don't add materials - check if any non-zero cost items exist
      const progression = configManager.getCharacterProgression();
      const costs = progression.breakthrough_costs.to_tongan.cost;
      const hasItemCosts = Object.entries(costs).some(
        ([id, qty]) => id !== 'ling_coins' && qty > 0,
      );

      if (hasItemCosts) {
        await expect(manager.breakthrough(playerId, char.id)).rejects.toThrow('Insufficient');
      }
    });

    it('increases max erosion on first breakthrough to tongan', async () => {
      const char = characterRepo.create(playerId, 'char_1001');
      characterRepo.updateLevel(char.id, 40);

      // Add breakthrough materials
      const progression = configManager.getCharacterProgression();
      const costs = progression.breakthrough_costs.to_tongan.cost;
      for (const [itemId, qty] of Object.entries(costs)) {
        if (itemId !== 'ling_coins' && qty > 0) {
          inventoryService.addItem(playerId, itemId, qty);
        }
      }

      const playerBefore = playerRepo.findById(playerId)!;
      await manager.breakthrough(playerId, char.id);
      const playerAfter = playerRepo.findById(playerId)!;

      expect(playerAfter.max_erosion).toBe(playerBefore.max_erosion + 5);
    });

    it('deducts ling_coins for breakthrough if cost > 0', async () => {
      const char = characterRepo.create(playerId, 'char_1001');
      characterRepo.updateLevel(char.id, 40);

      const progression = configManager.getCharacterProgression();
      const costs = progression.breakthrough_costs.to_tongan.cost;
      for (const [itemId, qty] of Object.entries(costs)) {
        if (itemId !== 'ling_coins' && qty > 0) {
          inventoryService.addItem(playerId, itemId, qty);
        }
      }

      const playerBefore = playerRepo.findById(playerId)!;
      await manager.breakthrough(playerId, char.id);
      const playerAfter = playerRepo.findById(playerId)!;

      const lingCoinCost = costs.ling_coins ?? 0;
      expect(playerAfter.ling_coins).toBe(playerBefore.ling_coins - lingCoinCost);
    });

    it('throws for non-existent character', async () => {
      await expect(manager.breakthrough(playerId, 'nonexistent')).rejects.toThrow(
        'Character not found',
      );
    });
  });
});
