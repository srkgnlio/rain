import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ErosionManager } from './ErosionManager.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { createTestDatabase } from '../db/database.js';
import type Database from 'better-sqlite3';

// ─── Pure Function Tests ───

describe('ErosionManager - Pure Functions', () => {
  describe('getTier', () => {
    it('returns safe for 0%', () => {
      expect(ErosionManager.getTier(0, 100)).toBe('safe');
    });

    it('returns safe for 49%', () => {
      expect(ErosionManager.getTier(49, 100)).toBe('safe');
    });

    it('returns danger for 50%', () => {
      expect(ErosionManager.getTier(50, 100)).toBe('danger');
    });

    it('returns danger for 69%', () => {
      expect(ErosionManager.getTier(69, 100)).toBe('danger');
    });

    it('returns entangled for 70%', () => {
      expect(ErosionManager.getTier(70, 100)).toBe('entangled');
    });

    it('returns entangled for 89%', () => {
      expect(ErosionManager.getTier(89, 100)).toBe('entangled');
    });

    it('returns soul_shatter for 90%', () => {
      expect(ErosionManager.getTier(90, 100)).toBe('soul_shatter');
    });

    it('returns soul_shatter for 100%', () => {
      expect(ErosionManager.getTier(100, 100)).toBe('soul_shatter');
    });

    it('returns soul_shatter when maxErosion is 0', () => {
      expect(ErosionManager.getTier(0, 0)).toBe('soul_shatter');
    });

    it('handles non-100 maxErosion correctly', () => {
      // 60 / 120 = 50% → danger
      expect(ErosionManager.getTier(60, 120)).toBe('danger');
    });
  });

  describe('getDebuffMultiplier', () => {
    it('returns 1.0 for safe tier', () => {
      expect(ErosionManager.getDebuffMultiplier(0, 100)).toBe(1.0);
    });

    it('returns 0.9 for danger tier', () => {
      expect(ErosionManager.getDebuffMultiplier(50, 100)).toBe(0.9);
    });

    it('returns 0.75 at exactly 70%', () => {
      expect(ErosionManager.getDebuffMultiplier(70, 100)).toBe(0.75);
    });

    it('returns value close to 0.01 at 89%', () => {
      const mult = ErosionManager.getDebuffMultiplier(89, 100);
      expect(mult).toBeCloseTo(0.01, 1);
    });

    it('returns decreasing values through entangled range', () => {
      const at70 = ErosionManager.getDebuffMultiplier(70, 100);
      const at80 = ErosionManager.getDebuffMultiplier(80, 100);
      const at89 = ErosionManager.getDebuffMultiplier(89, 100);
      expect(at70).toBeGreaterThan(at80);
      expect(at80).toBeGreaterThan(at89);
    });

    it('returns 0.5 for soul_shatter tier', () => {
      expect(ErosionManager.getDebuffMultiplier(90, 100)).toBe(0.5);
    });
  });

  describe('canFight', () => {
    it('returns true for safe', () => {
      expect(ErosionManager.canFight(0, 100)).toBe(true);
    });

    it('returns true for danger', () => {
      expect(ErosionManager.canFight(50, 100)).toBe(true);
    });

    it('returns false for entangled', () => {
      expect(ErosionManager.canFight(70, 100)).toBe(false);
    });

    it('returns false for soul_shatter', () => {
      expect(ErosionManager.canFight(90, 100)).toBe(false);
    });
  });

  describe('canProceed', () => {
    it('returns true for safe', () => {
      expect(ErosionManager.canProceed(0, 100)).toBe(true);
    });

    it('returns true for danger', () => {
      expect(ErosionManager.canProceed(50, 100)).toBe(true);
    });

    it('returns false for entangled', () => {
      expect(ErosionManager.canProceed(70, 100)).toBe(false);
    });

    it('returns false for soul_shatter', () => {
      expect(ErosionManager.canProceed(90, 100)).toBe(false);
    });
  });

  describe('isAfkPaused', () => {
    it('returns false for safe', () => {
      expect(ErosionManager.isAfkPaused(0, 100)).toBe(false);
    });

    it('returns false for danger', () => {
      expect(ErosionManager.isAfkPaused(50, 100)).toBe(false);
    });

    it('returns false for entangled', () => {
      expect(ErosionManager.isAfkPaused(70, 100)).toBe(false);
    });

    it('returns true for soul_shatter', () => {
      expect(ErosionManager.isAfkPaused(90, 100)).toBe(true);
    });
  });
});

// ─── Database Method Tests ───

describe('ErosionManager - Database Methods', () => {
  let db: Database.Database;
  let playerRepo: PlayerRepository;
  let configManager: ConfigManager;
  let erosionManager: ErosionManager;
  const playerId = 'test-player-1';

  beforeEach(() => {
    db = createTestDatabase();
    playerRepo = new PlayerRepository(db);
    configManager = ConfigManager.getInstance();
    configManager.load();
    erosionManager = new ErosionManager(playerRepo, configManager);

    // Create user and player
    db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
      playerId, 'testuser', 'hash'
    );
    playerRepo.create(playerId);
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  describe('addErosion', () => {
    it('adds erosion to player', async () => {
      await erosionManager.addErosion(playerId, 10);
      const player = playerRepo.findById(playerId)!;
      expect(player.erosion).toBe(10);
    });

    it('caps erosion at maxErosion', async () => {
      await erosionManager.addErosion(playerId, 150);
      const player = playerRepo.findById(playerId)!;
      expect(player.erosion).toBe(100); // max_erosion default is 100
    });

    it('accumulates erosion across calls', async () => {
      await erosionManager.addErosion(playerId, 30);
      await erosionManager.addErosion(playerId, 25);
      const player = playerRepo.findById(playerId)!;
      expect(player.erosion).toBe(55);
    });

    it('throws for non-existent player', async () => {
      await expect(erosionManager.addErosion('nonexistent', 10))
        .rejects.toThrow('Player not found');
    });
  });

  describe('recoverErosion', () => {
    it('reduces erosion based on time and base rate', async () => {
      await erosionManager.addErosion(playerId, 50);
      await erosionManager.recoverErosion(playerId, 10, 1);
      const player = playerRepo.findById(playerId)!;
      expect(player.erosion).toBeLessThan(50);
    });

    it('does not reduce erosion below 0', async () => {
      await erosionManager.addErosion(playerId, 5);
      await erosionManager.recoverErosion(playerId, 100, 1);
      const player = playerRepo.findById(playerId)!;
      expect(player.erosion).toBe(0);
    });

    it('throws for non-existent player', async () => {
      await expect(erosionManager.recoverErosion('nonexistent', 10, 1))
        .rejects.toThrow('Player not found');
    });
  });

  describe('increaseMaxErosion', () => {
    it('increases max erosion permanently', async () => {
      await erosionManager.increaseMaxErosion(playerId, 5);
      const player = playerRepo.findById(playerId)!;
      expect(player.max_erosion).toBe(105);
    });

    it('accumulates max erosion increases', async () => {
      await erosionManager.increaseMaxErosion(playerId, 5);
      await erosionManager.increaseMaxErosion(playerId, 5);
      const player = playerRepo.findById(playerId)!;
      expect(player.max_erosion).toBe(110);
    });

    it('throws for non-existent player', async () => {
      await expect(erosionManager.increaseMaxErosion('nonexistent', 5))
        .rejects.toThrow('Player not found');
    });
  });
});
