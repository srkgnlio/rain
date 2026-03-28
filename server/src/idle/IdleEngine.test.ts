import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { IdleEngine } from './IdleEngine.js';
import { ErosionManager } from '../erosion/ErosionManager.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { BuildingRepository } from '../db/repositories/BuildingRepository.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { createTestDatabase } from '../db/database.js';
import type Database from 'better-sqlite3';

describe('IdleEngine', () => {
  let db: Database.Database;
  let playerRepo: PlayerRepository;
  let buildingRepo: BuildingRepository;
  let configManager: ConfigManager;
  let erosionManager: ErosionManager;
  let engine: IdleEngine;
  const playerId = 'test-player-idle';

  beforeEach(() => {
    db = createTestDatabase();
    playerRepo = new PlayerRepository(db);
    buildingRepo = new BuildingRepository(db);

    ConfigManager.resetInstance();
    configManager = ConfigManager.getInstance();
    configManager.load();

    erosionManager = new ErosionManager(playerRepo, configManager);
    engine = new IdleEngine(playerRepo, buildingRepo, configManager, erosionManager);

    // Create user and player
    db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
      playerId, 'idleuser', 'hash'
    );
    const now = Math.floor(Date.now() / 1000);
    db.prepare(
      'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(playerId, 0, 100, 0, 0, 1, 1, 1, now - 3600); // last claim 1 hour ago

    // Initialize buildings
    buildingRepo.create(playerId, 'warehouse', 1);
    buildingRepo.create(playerId, 'control_room', 1);
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  // ─── calculateIdleRewards (pure function) ───

  describe('calculateIdleRewards', () => {
    it('calculates rewards using formula: base × coefficient × seconds', () => {
      const result = IdleEngine.calculateIdleRewards(
        100,   // elapsedSeconds
        1.5,   // chapterCoefficient
        10,    // baseLingCoinsPerSec
        5,     // baseYiGanPerSec
        8,     // warehouseBufferHours
        0,     // erosion
        100,   // maxErosion
      );

      expect(result.lingCoins).toBe(Math.floor(10 * 1.5 * 100));
      expect(result.yiGan).toBe(Math.floor(5 * 1.5 * 100));
      expect(result.elapsedSeconds).toBe(100);
      expect(result.cappedAtBuffer).toBe(false);
    });

    it('returns zero rewards when in soul_shatter tier', () => {
      const result = IdleEngine.calculateIdleRewards(
        3600,  // elapsedSeconds
        1.0,   // chapterCoefficient
        10,    // baseLingCoinsPerSec
        5,     // baseYiGanPerSec
        8,     // warehouseBufferHours
        95,    // erosion (95% of 100 = soul_shatter)
        100,   // maxErosion
      );

      expect(result.lingCoins).toBe(0);
      expect(result.yiGan).toBe(0);
      expect(result.elapsedSeconds).toBe(0);
      expect(result.cappedAtBuffer).toBe(false);
    });

    it('caps elapsed time at warehouse buffer limit', () => {
      const bufferHours = 8;
      const bufferSeconds = bufferHours * 3600;

      const result = IdleEngine.calculateIdleRewards(
        bufferSeconds + 10000, // exceeds buffer
        1.0,
        10,
        5,
        bufferHours,
        0,
        100,
      );

      expect(result.elapsedSeconds).toBe(bufferSeconds);
      expect(result.cappedAtBuffer).toBe(true);
      expect(result.lingCoins).toBe(Math.floor(10 * 1.0 * bufferSeconds));
      expect(result.yiGan).toBe(Math.floor(5 * 1.0 * bufferSeconds));
    });

    it('does not cap when elapsed time is within buffer', () => {
      const result = IdleEngine.calculateIdleRewards(
        3600,  // 1 hour, within 8-hour buffer
        1.0,
        10,
        5,
        8,
        0,
        100,
      );

      expect(result.elapsedSeconds).toBe(3600);
      expect(result.cappedAtBuffer).toBe(false);
    });

    it('returns zero rewards when base rates are zero', () => {
      const result = IdleEngine.calculateIdleRewards(
        3600,
        1.0,
        0,
        0,
        8,
        0,
        100,
      );

      expect(result.lingCoins).toBe(0);
      expect(result.yiGan).toBe(0);
    });

    it('returns zero rewards when elapsed seconds is zero', () => {
      const result = IdleEngine.calculateIdleRewards(
        0,
        1.0,
        10,
        5,
        8,
        0,
        100,
      );

      expect(result.lingCoins).toBe(0);
      expect(result.yiGan).toBe(0);
      expect(result.elapsedSeconds).toBe(0);
    });

    it('floors the reward values', () => {
      const result = IdleEngine.calculateIdleRewards(
        7,     // elapsedSeconds
        1.5,   // chapterCoefficient
        3,     // baseLingCoinsPerSec → 3 * 1.5 * 7 = 31.5 → 31
        2,     // baseYiGanPerSec → 2 * 1.5 * 7 = 21
        8,
        0,
        100,
      );

      expect(result.lingCoins).toBe(31);
      expect(result.yiGan).toBe(21);
    });

    it('returns zero for non-soul_shatter but paused tiers correctly', () => {
      // danger tier (50-69%) should NOT pause AFK
      const result = IdleEngine.calculateIdleRewards(
        100,
        1.0,
        10,
        5,
        8,
        55,    // 55% = danger
        100,
      );

      expect(result.lingCoins).toBe(1000);
      expect(result.yiGan).toBe(500);
    });

    it('returns zero when maxErosion is 0 (treated as soul_shatter)', () => {
      const result = IdleEngine.calculateIdleRewards(
        100,
        1.0,
        10,
        5,
        8,
        0,
        0,     // maxErosion = 0 → soul_shatter
      );

      expect(result.lingCoins).toBe(0);
      expect(result.yiGan).toBe(0);
    });
  });

  // ─── claimRewards (instance method) ───

  describe('claimRewards', () => {
    it('adds rewards to player resources', () => {
      const playerBefore = playerRepo.findById(playerId)!;
      expect(playerBefore.ling_coins).toBe(0);
      expect(playerBefore.yi_gan).toBe(0);

      const result = engine.claimRewards(playerId);

      const playerAfter = playerRepo.findById(playerId)!;
      expect(playerAfter.ling_coins).toBe(result.lingCoins);
      expect(playerAfter.yi_gan).toBe(result.yiGan);
    });

    it('updates lastClaimTs to current time', () => {
      const beforeClaim = Math.floor(Date.now() / 1000);
      engine.claimRewards(playerId);
      const afterClaim = Math.floor(Date.now() / 1000);

      const player = playerRepo.findById(playerId)!;
      expect(player.last_claim_ts).toBeGreaterThanOrEqual(beforeClaim);
      expect(player.last_claim_ts).toBeLessThanOrEqual(afterClaim);
    });

    it('returns zero rewards when player is in soul_shatter', () => {
      // Set erosion to soul_shatter level
      playerRepo.update(playerId, { erosion: 95 });

      const result = engine.claimRewards(playerId);

      expect(result.lingCoins).toBe(0);
      expect(result.yiGan).toBe(0);
    });

    it('throws for non-existent player', () => {
      expect(() => engine.claimRewards('nonexistent')).toThrow('Player not found');
    });

    it('recovers erosion based on elapsed minutes', () => {
      // Set some erosion and a last_claim_ts 1 hour ago
      const oneHourAgo = Math.floor(Date.now() / 1000) - 3600;
      playerRepo.update(playerId, { erosion: 30, last_claim_ts: oneHourAgo });

      engine.claimRewards(playerId);

      const player = playerRepo.findById(playerId)!;
      // Erosion should have decreased (control_room level 1 = 1.0 per min, 60 min = 60 recovery)
      expect(player.erosion).toBeLessThan(30);
    });

    it('accumulates rewards on top of existing resources', () => {
      playerRepo.update(playerId, { ling_coins: 500, yi_gan: 200 });

      const result = engine.claimRewards(playerId);

      const player = playerRepo.findById(playerId)!;
      expect(player.ling_coins).toBe(500 + result.lingCoins);
      expect(player.yi_gan).toBe(200 + result.yiGan);
    });

    it('uses highest_chapter for chapter config lookup', () => {
      // Player with highest_chapter = 1 should use chapter_1 config
      const player = playerRepo.findById(playerId)!;
      expect(player.highest_chapter).toBe(1);

      // Should not throw - chapter_1 exists
      const result = engine.claimRewards(playerId);
      expect(result).toBeDefined();
    });

    it('falls back to chapter_1 when highest_chapter is 0', () => {
      playerRepo.update(playerId, { highest_chapter: 0 });

      // Should not throw - falls back to chapter_1
      const result = engine.claimRewards(playerId);
      expect(result).toBeDefined();
    });
  });
});
