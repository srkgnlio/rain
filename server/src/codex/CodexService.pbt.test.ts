import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import type Database from 'better-sqlite3';
import { CodexService } from './CodexService.js';
import { CodexRepository } from '../db/repositories/CodexRepository.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { createTestDatabase } from '../db/database.js';

// ─── Generators ───

/** Random entry ID: alphanumeric string prefixed with type */
const entryIdArb = fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), {
  minLength: 1,
  maxLength: 12,
});

/** Number of repeat unlock attempts: 1..10 */
const repeatCountArb = fc.integer({ min: 1, max: 10 });

/** Number of distinct entries to unlock: 1..20 */
const distinctCountArb = fc.integer({ min: 1, max: 20 });

// ─── Property 24: 图鉴解锁幂等性与进度计算 ───
// Feature: rain-city-necropolis, Property 24: 图鉴解锁幂等性与进度计算
// **Validates: Requirements 9.2, 9.3, 9.5**

describe('Property 24: 图鉴解锁幂等性与进度计算', () => {
  let db: Database.Database;
  let codexRepo: CodexRepository;
  let configManager: ConfigManager;
  let service: CodexService;
  const playerId = 'pbt-player-codex';

  beforeEach(() => {
    db = createTestDatabase();
    codexRepo = new CodexRepository(db);

    ConfigManager.resetInstance();
    configManager = ConfigManager.getInstance();
    configManager.load();

    service = new CodexService(codexRepo, configManager);

    // Create user and player for foreign key constraints
    db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
      playerId, 'pbt_codex_user', 'hash'
    );
    db.prepare(
      'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, 0, 100, 0, 0, 1, 1, 0, ?)'
    ).run(playerId, Math.floor(Date.now() / 1000));
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  it('unlocking the same character multiple times is idempotent (count stays 1)', () => {
    fc.assert(
      fc.property(entryIdArb, repeatCountArb, (entryId, repeatCount) => {
        // Fresh DB per iteration — recreate
        const localDb = createTestDatabase();
        const localRepo = new CodexRepository(localDb);
        const localService = new CodexService(localRepo, configManager);
        const pid = 'idem-char-player';

        localDb.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
          pid, `idem_char_${entryId}`, 'hash'
        );
        localDb.prepare(
          'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, 0, 100, 0, 0, 1, 1, 0, ?)'
        ).run(pid, Math.floor(Date.now() / 1000));

        // Unlock the same character entry repeatCount times
        for (let i = 0; i < repeatCount; i++) {
          localService.unlockCharacter(pid, `char_${entryId}`);
        }

        const progress = localService.getProgress(pid);
        expect(progress.characters.unlocked).toBe(1);
        expect(progress.characters.entries).toHaveLength(1);

        localDb.close();
      }),
      { numRuns: 100 },
    );
  });

  it('unlocking the same anomaly multiple times is idempotent (count stays 1)', () => {
    fc.assert(
      fc.property(entryIdArb, repeatCountArb, (entryId, repeatCount) => {
        const localDb = createTestDatabase();
        const localRepo = new CodexRepository(localDb);
        const localService = new CodexService(localRepo, configManager);
        const pid = 'idem-anom-player';

        localDb.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
          pid, `idem_anom_${entryId}`, 'hash'
        );
        localDb.prepare(
          'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, 0, 100, 0, 0, 1, 1, 0, ?)'
        ).run(pid, Math.floor(Date.now() / 1000));

        for (let i = 0; i < repeatCount; i++) {
          localService.unlockAnomaly(pid, `anomaly_${entryId}`);
        }

        const progress = localService.getProgress(pid);
        expect(progress.anomalies.unlocked).toBe(1);
        expect(progress.anomalies.entries).toHaveLength(1);

        localDb.close();
      }),
      { numRuns: 100 },
    );
  });

  it('unlocking N distinct character entries results in exactly N unlocked', () => {
    fc.assert(
      fc.property(distinctCountArb, (n) => {
        const localDb = createTestDatabase();
        const localRepo = new CodexRepository(localDb);
        const localService = new CodexService(localRepo, configManager);
        const pid = 'distinct-char-player';

        localDb.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
          pid, 'distinct_char_user', 'hash'
        );
        localDb.prepare(
          'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, 0, 100, 0, 0, 1, 1, 0, ?)'
        ).run(pid, Math.floor(Date.now() / 1000));

        // Unlock N distinct entries
        for (let i = 0; i < n; i++) {
          localService.unlockCharacter(pid, `char_distinct_${i}`);
        }

        const progress = localService.getProgress(pid);
        expect(progress.characters.unlocked).toBe(n);
        expect(progress.characters.entries).toHaveLength(n);

        localDb.close();
      }),
      { numRuns: 100 },
    );
  });

  it('unlocking N distinct anomaly entries results in exactly N unlocked', () => {
    fc.assert(
      fc.property(distinctCountArb, (n) => {
        const localDb = createTestDatabase();
        const localRepo = new CodexRepository(localDb);
        const localService = new CodexService(localRepo, configManager);
        const pid = 'distinct-anom-player';

        localDb.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
          pid, 'distinct_anom_user', 'hash'
        );
        localDb.prepare(
          'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, 0, 100, 0, 0, 1, 1, 0, ?)'
        ).run(pid, Math.floor(Date.now() / 1000));

        for (let i = 0; i < n; i++) {
          localService.unlockAnomaly(pid, `anomaly_distinct_${i}`);
        }

        const progress = localService.getProgress(pid);
        expect(progress.anomalies.unlocked).toBe(n);
        expect(progress.anomalies.entries).toHaveLength(n);

        localDb.close();
      }),
      { numRuns: 100 },
    );
  });

  it('progress unlocked count is always <= total count for characters', () => {
    fc.assert(
      fc.property(distinctCountArb, (n) => {
        const localDb = createTestDatabase();
        const localRepo = new CodexRepository(localDb);
        const localService = new CodexService(localRepo, configManager);
        const pid = 'leq-char-player';

        localDb.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
          pid, 'leq_char_user', 'hash'
        );
        localDb.prepare(
          'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, 0, 100, 0, 0, 1, 1, 0, ?)'
        ).run(pid, Math.floor(Date.now() / 1000));

        // Unlock some character entries (using config character IDs to stay within known total)
        const allChars = Object.keys(configManager.getAllCharacters());
        const toUnlock = Math.min(n, allChars.length);
        for (let i = 0; i < toUnlock; i++) {
          localService.unlockCharacter(pid, allChars[i]);
        }

        const progress = localService.getProgress(pid);
        expect(progress.characters.unlocked).toBeLessThanOrEqual(progress.characters.total);

        localDb.close();
      }),
      { numRuns: 100 },
    );
  });

  it('entries list length matches unlocked count', () => {
    fc.assert(
      fc.property(distinctCountArb, repeatCountArb, (distinctN, repeats) => {
        const localDb = createTestDatabase();
        const localRepo = new CodexRepository(localDb);
        const localService = new CodexService(localRepo, configManager);
        const pid = 'len-match-player';

        localDb.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
          pid, 'len_match_user', 'hash'
        );
        localDb.prepare(
          'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, 0, 100, 0, 0, 1, 1, 0, ?)'
        ).run(pid, Math.floor(Date.now() / 1000));

        // Unlock distinctN unique characters, each repeated `repeats` times
        for (let i = 0; i < distinctN; i++) {
          for (let r = 0; r < repeats; r++) {
            localService.unlockCharacter(pid, `char_len_${i}`);
          }
        }

        // Also unlock some anomalies
        for (let i = 0; i < distinctN; i++) {
          for (let r = 0; r < repeats; r++) {
            localService.unlockAnomaly(pid, `anomaly_len_${i}`);
          }
        }

        const progress = localService.getProgress(pid);

        // entries list length must match unlocked count
        expect(progress.characters.entries.length).toBe(progress.characters.unlocked);
        expect(progress.anomalies.entries.length).toBe(progress.anomalies.unlocked);

        // unlocked count should be exactly distinctN (idempotent repeats don't add)
        expect(progress.characters.unlocked).toBe(distinctN);
        expect(progress.anomalies.unlocked).toBe(distinctN);

        localDb.close();
      }),
      { numRuns: 100 },
    );
  });
});
