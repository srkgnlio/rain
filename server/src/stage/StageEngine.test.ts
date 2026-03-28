import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { StageEngine } from './StageEngine.js';
import { ErosionManager } from '../erosion/ErosionManager.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { CharacterRepository } from '../db/repositories/CharacterRepository.js';
import { InventoryRepository } from '../db/repositories/InventoryRepository.js';
import { InventoryService } from '../inventory/InventoryService.js';
import { CharacterManager } from '../character/CharacterManager.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { createTestDatabase } from '../db/database.js';
import type Database from 'better-sqlite3';

describe('StageEngine', () => {
  let db: Database.Database;
  let playerRepo: PlayerRepository;
  let characterRepo: CharacterRepository;
  let inventoryRepo: InventoryRepository;
  let inventoryService: InventoryService;
  let configManager: ConfigManager;
  let erosionManager: ErosionManager;
  let characterManager: CharacterManager;
  let engine: StageEngine;
  const playerId = 'test-player-stage';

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
      playerId, 'stageuser', 'hash',
    );
    db.prepare(
      'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(playerId, 0, 100, 1000, 500, 1, 1, 1, Math.floor(Date.now() / 1000));

    // Give the player a character
    characterRepo.create(playerId, 'char_1001');
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  // ─── calculateSuccessRate (static pure function) ───

  describe('calculateSuccessRate', () => {
    it('returns baseRate when stats equal difficulty', () => {
      const rate = StageEngine.calculateSuccessRate(0.5, 100, 100);
      expect(rate).toBeCloseTo(0.5);
    });

    it('increases rate when stats exceed difficulty', () => {
      // baseRate + (200 - 100) / 100 = 0.5 + 1.0 = 1.5 → capped at 0.95
      const rate = StageEngine.calculateSuccessRate(0.5, 200, 100);
      expect(rate).toBe(0.95);
    });

    it('decreases rate when difficulty exceeds stats', () => {
      // baseRate + (50 - 100) / 100 = 0.5 + (-0.5) = 0.0
      const rate = StageEngine.calculateSuccessRate(0.5, 50, 100);
      expect(rate).toBeCloseTo(0.0);
    });

    it('clamps to 0 when result would be negative', () => {
      // 0.1 + (0 - 200) / 100 = 0.1 - 2.0 = -1.9 → clamped to 0
      const rate = StageEngine.calculateSuccessRate(0.1, 0, 200);
      expect(rate).toBe(0);
    });

    it('clamps to 0.95 when result would exceed cap', () => {
      const rate = StageEngine.calculateSuccessRate(0.9, 500, 0);
      expect(rate).toBe(0.95);
    });

    it('returns 0 when baseRate is 0 and stats equal difficulty', () => {
      const rate = StageEngine.calculateSuccessRate(0, 100, 100);
      expect(rate).toBe(0);
    });

    it('handles fractional results correctly', () => {
      // 0.3 + (110 - 100) / 100 = 0.3 + 0.1 = 0.4
      const rate = StageEngine.calculateSuccessRate(0.3, 110, 100);
      expect(rate).toBeCloseTo(0.4);
    });
  });

  // ─── challenge (instance method) ───

  describe('challenge', () => {
    it('succeeds when rng returns value below success rate', async () => {
      const result = await engine.challenge(playerId, () => 0.0); // always succeed
      expect(result.success).toBe(true);
      expect(result.erosionAdded).toBe(1);
    });

    it('fails when rng returns value above success rate', async () => {
      const result = await engine.challenge(playerId, () => 0.99); // always fail
      expect(result.success).toBe(false);
      expect(result.erosionAdded).toBe(1);
    });

    it('advances stage on success', async () => {
      const playerBefore = playerRepo.findById(playerId)!;
      expect(playerBefore.current_stage).toBe(1);

      const result = await engine.challenge(playerId, () => 0.0);
      expect(result.success).toBe(true);
      expect(result.newStage).toBe(2);

      const playerAfter = playerRepo.findById(playerId)!;
      expect(playerAfter.current_stage).toBe(2);
    });

    it('does not advance stage on failure', async () => {
      const result = await engine.challenge(playerId, () => 0.99);
      expect(result.success).toBe(false);
      expect(result.newStage).toBeUndefined();

      const player = playerRepo.findById(playerId)!;
      expect(player.current_stage).toBe(1);
    });

    it('always adds 1 erosion regardless of outcome', async () => {
      const playerBefore = playerRepo.findById(playerId)!;
      expect(playerBefore.erosion).toBe(0);

      await engine.challenge(playerId, () => 0.99); // fail

      const playerAfter = playerRepo.findById(playerId)!;
      expect(playerAfter.erosion).toBe(1);
    });

    it('throws when erosion is too high (entangled tier)', async () => {
      // Set erosion to entangled tier (70%+)
      playerRepo.update(playerId, { erosion: 75 });

      await expect(engine.challenge(playerId, () => 0.0)).rejects.toThrow(
        'Erosion too high to fight',
      );
    });

    it('throws when erosion is at soul_shatter tier', async () => {
      playerRepo.update(playerId, { erosion: 95 });

      await expect(engine.challenge(playerId, () => 0.0)).rejects.toThrow(
        'Erosion too high to fight',
      );
    });

    it('allows fighting in danger tier', async () => {
      // Set erosion to danger tier (50-69%)
      playerRepo.update(playerId, { erosion: 55 });

      const result = await engine.challenge(playerId, () => 0.0);
      expect(result.success).toBe(true);
      expect(result.erosionAdded).toBe(1);
    });

    it('throws for non-existent player', async () => {
      await expect(engine.challenge('nonexistent', () => 0.0)).rejects.toThrow(
        'Player not found',
      );
    });

    it('gives rewards on success', async () => {
      const result = await engine.challenge(playerId, () => 0.0);
      expect(result.success).toBe(true);
      // Rewards depend on config; just verify the field exists
      expect(result.rewards).toBeDefined();
    });

    it('does not give rewards on failure', async () => {
      const result = await engine.challenge(playerId, () => 0.99);
      expect(result.success).toBe(false);
      expect(result.rewards).toBeUndefined();
    });

    it('unlocks next chapter on BOSS stage clear', async () => {
      // Move player to the BOSS stage (stage 100 in chapter_1)
      playerRepo.update(playerId, { current_stage: 100 });

      const result = await engine.challenge(playerId, () => 0.0);
      expect(result.success).toBe(true);
      expect(result.newChapter).toBe(2);
      expect(result.newStage).toBe(1);

      const player = playerRepo.findById(playerId)!;
      expect(player.current_chapter).toBe(2);
      expect(player.current_stage).toBe(1);
      expect(player.highest_chapter).toBe(2);
    });

    it('updates highest_chapter only if new chapter is higher', async () => {
      // Set highest_chapter to 3 (already cleared further)
      playerRepo.update(playerId, { current_stage: 100, highest_chapter: 3 });

      const result = await engine.challenge(playerId, () => 0.0);
      expect(result.success).toBe(true);
      expect(result.newChapter).toBe(2);

      const player = playerRepo.findById(playerId)!;
      // highest_chapter should remain 3 since 2 < 3
      expect(player.highest_chapter).toBe(3);
    });

    it('accumulates erosion across multiple challenges', async () => {
      await engine.challenge(playerId, () => 0.0);
      await engine.challenge(playerId, () => 0.0);
      await engine.challenge(playerId, () => 0.99);

      const player = playerRepo.findById(playerId)!;
      expect(player.erosion).toBe(3);
    });
  });
});
