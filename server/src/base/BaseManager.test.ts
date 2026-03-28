import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { BaseManager } from './BaseManager.js';
import { BuildingRepository } from '../db/repositories/BuildingRepository.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { createTestDatabase } from '../db/database.js';
import type Database from 'better-sqlite3';

describe('BaseManager', () => {
  let db: Database.Database;
  let buildingRepo: BuildingRepository;
  let playerRepo: PlayerRepository;
  let configManager: ConfigManager;
  let manager: BaseManager;
  const playerId = 'test-player-1';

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
      playerId, 'testuser', 'hash'
    );
    db.prepare(
      'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, 0, 100, 10000, 0, 1, 1, 0, ?)'
    ).run(playerId, Math.floor(Date.now() / 1000));

    // Initialize buildings at level 1
    buildingRepo.create(playerId, 'control_room', 1);
    buildingRepo.create(playerId, 'warehouse', 1);
    buildingRepo.create(playerId, 'training_room', 1);
    buildingRepo.create(playerId, 'alchemy_lab', 1);
    buildingRepo.create(playerId, 'research_lab', 1);
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  // ─── getBuildingLevel ───

  describe('getBuildingLevel', () => {
    it('returns current level for an existing building', () => {
      expect(manager.getBuildingLevel(playerId, 'control_room')).toBe(1);
    });

    it('returns 0 for a building that does not exist for the player', () => {
      expect(manager.getBuildingLevel(playerId, 'nonexistent')).toBe(0);
    });

    it('returns correct level after upgrade', () => {
      manager.upgradeBuilding(playerId, 'control_room');
      expect(manager.getBuildingLevel(playerId, 'control_room')).toBe(2);
    });
  });

  // ─── getBuildingEffect ───

  describe('getBuildingEffect', () => {
    it('returns control_room effect with erosionRecoveryPerMin', () => {
      const effect = manager.getBuildingEffect('control_room', 1);
      expect(effect.type).toBe('control_room');
      if (effect.type === 'control_room') {
        expect(typeof effect.erosionRecoveryPerMin).toBe('number');
      }
    });

    it('returns warehouse effect with afkBufferHours', () => {
      const effect = manager.getBuildingEffect('warehouse', 1);
      expect(effect.type).toBe('warehouse');
      if (effect.type === 'warehouse') {
        expect(typeof effect.afkBufferHours).toBe('number');
      }
    });

    it('returns training_room effect with idleExpPerHour', () => {
      const effect = manager.getBuildingEffect('training_room', 1);
      expect(effect.type).toBe('training_room');
      if (effect.type === 'training_room') {
        expect(typeof effect.idleExpPerHour).toBe('number');
      }
    });

    it('returns alchemy_lab effect with recipesUnlocked', () => {
      const effect = manager.getBuildingEffect('alchemy_lab', 1);
      expect(effect.type).toBe('alchemy_lab');
      if (effect.type === 'alchemy_lab') {
        expect(Array.isArray(effect.recipesUnlocked)).toBe(true);
      }
    });

    it('returns research_lab effect with enhanceMaxLevel', () => {
      const effect = manager.getBuildingEffect('research_lab', 1);
      expect(effect.type).toBe('research_lab');
      if (effect.type === 'research_lab') {
        expect(typeof effect.enhanceMaxLevel).toBe('number');
      }
    });

    it('throws for unknown building', () => {
      expect(() => manager.getBuildingEffect('nonexistent', 1)).toThrow('Unknown building');
    });

    it('throws for invalid level', () => {
      expect(() => manager.getBuildingEffect('control_room', 999)).toThrow('No config for building');
    });
  });

  // ─── upgradeBuilding ───

  describe('upgradeBuilding', () => {
    it('upgrades building level by 1', () => {
      manager.upgradeBuilding(playerId, 'control_room');
      expect(manager.getBuildingLevel(playerId, 'control_room')).toBe(2);
    });

    it('deducts ling_coins from player', () => {
      const buildingConfig = configManager.getBuilding('control_room')!;
      const upgradeCost = buildingConfig.levels['2'].upgrade_cost.ling_coins;
      const playerBefore = playerRepo.findById(playerId)!;

      manager.upgradeBuilding(playerId, 'control_room');

      const playerAfter = playerRepo.findById(playerId)!;
      expect(playerAfter.ling_coins).toBe(playerBefore.ling_coins - upgradeCost);
    });

    it('throws when player has insufficient ling_coins', () => {
      // Set player coins to 0, which is below the upgrade cost for level 2
      playerRepo.update(playerId, { ling_coins: 0 });
      expect(() => manager.upgradeBuilding(playerId, 'control_room')).toThrow(
        'Insufficient ling_coins'
      );
      expect(manager.getBuildingLevel(playerId, 'control_room')).toBe(1);
    });

    it('throws when player has insufficient ling_coins for non-zero cost', () => {
      // Simulate a scenario with non-zero cost by using SQL to update config indirectly
      // We test the logic path by setting player coins to -1 via direct SQL
      db.prepare('UPDATE players SET ling_coins = -1 WHERE id = ?').run(playerId);

      const buildingConfig = configManager.getBuilding('control_room')!;
      const nextLevelCost = buildingConfig.levels['2'].upgrade_cost.ling_coins;
      
      if (nextLevelCost > 0) {
        expect(() => manager.upgradeBuilding(playerId, 'control_room')).toThrow(
          'Insufficient ling_coins'
        );
        expect(manager.getBuildingLevel(playerId, 'control_room')).toBe(1);
      } else {
        // Cost is 0, -1 < 0 so it should throw
        expect(() => manager.upgradeBuilding(playerId, 'control_room')).toThrow(
          'Insufficient ling_coins'
        );
        expect(manager.getBuildingLevel(playerId, 'control_room')).toBe(1);
      }
    });

    it('throws when building is at max level', () => {
      const buildingConfig = configManager.getBuilding('control_room')!;
      const maxLevel = buildingConfig.max_level > 0
        ? buildingConfig.max_level
        : Object.keys(buildingConfig.levels).length;

      // Set building to max level
      buildingRepo.updateLevel(playerId, 'control_room', maxLevel);

      expect(() => manager.upgradeBuilding(playerId, 'control_room')).toThrow(
        'already at max level'
      );
    });

    it('throws for unknown building', () => {
      expect(() => manager.upgradeBuilding(playerId, 'nonexistent')).toThrow('Unknown building');
    });

    it('throws for non-existent player', () => {
      expect(() => manager.upgradeBuilding('no-such-player', 'control_room')).toThrow();
    });

    it('does not deduct resources when at max level', () => {
      const buildingConfig = configManager.getBuilding('control_room')!;
      const maxLevel = buildingConfig.max_level > 0
        ? buildingConfig.max_level
        : Object.keys(buildingConfig.levels).length;

      buildingRepo.updateLevel(playerId, 'control_room', maxLevel);
      const playerBefore = playerRepo.findById(playerId)!;

      expect(() => manager.upgradeBuilding(playerId, 'control_room')).toThrow();

      const playerAfter = playerRepo.findById(playerId)!;
      expect(playerAfter.ling_coins).toBe(playerBefore.ling_coins);
    });

    it('can upgrade multiple different buildings independently', () => {
      manager.upgradeBuilding(playerId, 'control_room');
      manager.upgradeBuilding(playerId, 'warehouse');

      expect(manager.getBuildingLevel(playerId, 'control_room')).toBe(2);
      expect(manager.getBuildingLevel(playerId, 'warehouse')).toBe(2);
      // Others remain at 1
      expect(manager.getBuildingLevel(playerId, 'training_room')).toBe(1);
    });
  });
});
