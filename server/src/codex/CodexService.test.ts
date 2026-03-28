import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { CodexService } from './CodexService.js';
import { CodexRepository } from '../db/repositories/CodexRepository.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { createTestDatabase } from '../db/database.js';
import type Database from 'better-sqlite3';

describe('CodexService', () => {
  let db: Database.Database;
  let codexRepo: CodexRepository;
  let configManager: ConfigManager;
  let service: CodexService;
  const playerId = 'test-player-1';

  beforeEach(() => {
    db = createTestDatabase();
    codexRepo = new CodexRepository(db);

    ConfigManager.resetInstance();
    configManager = ConfigManager.getInstance();
    configManager.load();

    service = new CodexService(codexRepo, configManager);

    // Create user and player for foreign key constraints
    db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
      playerId, 'testuser', 'hash'
    );
    db.prepare(
      'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, 0, 100, 0, 0, 1, 1, 0, ?)'
    ).run(playerId, Math.floor(Date.now() / 1000));
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  // ─── unlockCharacter ───

  describe('unlockCharacter', () => {
    it('unlocks a character codex entry', () => {
      service.unlockCharacter(playerId, 'char_1001');
      const progress = service.getProgress(playerId);
      expect(progress.characters.unlocked).toBe(1);
      expect(progress.characters.entries).toHaveLength(1);
      expect(progress.characters.entries[0].entryId).toBe('char_1001');
      expect(progress.characters.entries[0].entryType).toBe('character');
    });

    it('is idempotent — repeated unlock does not increase count', () => {
      service.unlockCharacter(playerId, 'char_1001');
      service.unlockCharacter(playerId, 'char_1001');
      service.unlockCharacter(playerId, 'char_1001');
      const progress = service.getProgress(playerId);
      expect(progress.characters.unlocked).toBe(1);
      expect(progress.characters.entries).toHaveLength(1);
    });

    it('can unlock multiple different characters', () => {
      service.unlockCharacter(playerId, 'char_1001');
      service.unlockCharacter(playerId, 'char_1002');
      const progress = service.getProgress(playerId);
      expect(progress.characters.unlocked).toBe(2);
      expect(progress.characters.entries).toHaveLength(2);
    });
  });

  // ─── unlockAnomaly ───

  describe('unlockAnomaly', () => {
    it('unlocks an anomaly codex entry', () => {
      service.unlockAnomaly(playerId, 'anomaly_001');
      const progress = service.getProgress(playerId);
      expect(progress.anomalies.unlocked).toBe(1);
      expect(progress.anomalies.entries).toHaveLength(1);
      expect(progress.anomalies.entries[0].entryId).toBe('anomaly_001');
      expect(progress.anomalies.entries[0].entryType).toBe('anomaly');
    });

    it('is idempotent — repeated unlock does not increase count', () => {
      service.unlockAnomaly(playerId, 'anomaly_001');
      service.unlockAnomaly(playerId, 'anomaly_001');
      const progress = service.getProgress(playerId);
      expect(progress.anomalies.unlocked).toBe(1);
      expect(progress.anomalies.entries).toHaveLength(1);
    });

    it('can unlock multiple different anomalies', () => {
      service.unlockAnomaly(playerId, 'anomaly_001');
      service.unlockAnomaly(playerId, 'anomaly_002');
      const progress = service.getProgress(playerId);
      expect(progress.anomalies.unlocked).toBe(2);
    });
  });

  // ─── getProgress ───

  describe('getProgress', () => {
    it('returns zero progress for player with no unlocks', () => {
      const progress = service.getProgress(playerId);
      expect(progress.characters.unlocked).toBe(0);
      expect(progress.characters.entries).toEqual([]);
      expect(progress.anomalies.unlocked).toBe(0);
      expect(progress.anomalies.entries).toEqual([]);
    });

    it('returns correct total character count from config', () => {
      const progress = service.getProgress(playerId);
      const allChars = configManager.getAllCharacters();
      const expectedTotal = Object.keys(allChars).length;
      expect(progress.characters.total).toBe(expectedTotal);
      expect(progress.characters.total).toBeGreaterThan(0);
    });

    it('tracks character and anomaly progress independently', () => {
      service.unlockCharacter(playerId, 'char_1001');
      service.unlockAnomaly(playerId, 'anomaly_001');
      const progress = service.getProgress(playerId);
      expect(progress.characters.unlocked).toBe(1);
      expect(progress.anomalies.unlocked).toBe(1);
    });

    it('entries include unlockedAt timestamp', () => {
      service.unlockCharacter(playerId, 'char_1001');
      const progress = service.getProgress(playerId);
      expect(progress.characters.entries[0].unlockedAt).toBeDefined();
      expect(typeof progress.characters.entries[0].unlockedAt).toBe('number');
    });

    it('isolates progress between different players', () => {
      const player2 = 'test-player-2';
      db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
        player2, 'testuser2', 'hash'
      );
      db.prepare(
        'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, 0, 100, 0, 0, 1, 1, 0, ?)'
      ).run(player2, Math.floor(Date.now() / 1000));

      service.unlockCharacter(playerId, 'char_1001');
      service.unlockCharacter(player2, 'char_1002');

      const progress1 = service.getProgress(playerId);
      const progress2 = service.getProgress(player2);

      expect(progress1.characters.unlocked).toBe(1);
      expect(progress1.characters.entries[0].entryId).toBe('char_1001');
      expect(progress2.characters.unlocked).toBe(1);
      expect(progress2.characters.entries[0].entryId).toBe('char_1002');
    });
  });
});
