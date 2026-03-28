import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import type Database from 'better-sqlite3';
import { ErosionManager } from './ErosionManager.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { createTestDatabase } from '../db/database.js';

// ─── Generators ───

/** currentErosion: integer 0..500 */
const erosionArb = fc.integer({ min: 0, max: 500 });

/** maxErosion: integer 1..500 (must be positive for meaningful percentage) */
const maxErosionArb = fc.integer({ min: 1, max: 500 });

// ─── Property 5: 侵蚀档位分类正确性 ───
// Feature: rain-city-necropolis, Property 5: 侵蚀档位分类正确性
// **Validates: Requirements 2.3, 2.4, 2.5, 2.6**

describe('Property 5: 侵蚀档位分类正确性', () => {
  it('getTier returns correct tier based on percentage thresholds', () => {
    fc.assert(
      fc.property(erosionArb, maxErosionArb, (currentErosion, maxErosion) => {
        const percent = (currentErosion / maxErosion) * 100;
        const tier = ErosionManager.getTier(currentErosion, maxErosion);

        if (percent >= 90) {
          expect(tier).toBe('soul_shatter');
        } else if (percent >= 70) {
          expect(tier).toBe('entangled');
        } else if (percent >= 50) {
          expect(tier).toBe('danger');
        } else {
          expect(tier).toBe('safe');
        }
      }),
      { numRuns: 200 },
    );
  });

  it('getDebuffMultiplier returns correct value for each tier', () => {
    fc.assert(
      fc.property(erosionArb, maxErosionArb, (currentErosion, maxErosion) => {
        const tier = ErosionManager.getTier(currentErosion, maxErosion);
        const mult = ErosionManager.getDebuffMultiplier(currentErosion, maxErosion);

        switch (tier) {
          case 'safe':
            expect(mult).toBe(1.0);
            break;
          case 'danger':
            expect(mult).toBe(0.9);
            break;
          case 'entangled':
            expect(mult).toBeGreaterThanOrEqual(0.01);
            expect(mult).toBeLessThanOrEqual(0.75);
            break;
          case 'soul_shatter':
            expect(mult).toBe(0.5);
            break;
        }
      }),
      { numRuns: 200 },
    );
  });

  it('canFight and canProceed are true only for safe and danger tiers', () => {
    fc.assert(
      fc.property(erosionArb, maxErosionArb, (currentErosion, maxErosion) => {
        const tier = ErosionManager.getTier(currentErosion, maxErosion);
        const fight = ErosionManager.canFight(currentErosion, maxErosion);
        const proceed = ErosionManager.canProceed(currentErosion, maxErosion);

        if (tier === 'safe' || tier === 'danger') {
          expect(fight).toBe(true);
          expect(proceed).toBe(true);
        } else {
          expect(fight).toBe(false);
          expect(proceed).toBe(false);
        }
      }),
      { numRuns: 200 },
    );
  });

  it('isAfkPaused is true only for soul_shatter tier', () => {
    fc.assert(
      fc.property(erosionArb, maxErosionArb, (currentErosion, maxErosion) => {
        const tier = ErosionManager.getTier(currentErosion, maxErosion);
        const paused = ErosionManager.isAfkPaused(currentErosion, maxErosion);

        expect(paused).toBe(tier === 'soul_shatter');
      }),
      { numRuns: 200 },
    );
  });

  it('debuff multiplier is always between 0 and 1 inclusive', () => {
    fc.assert(
      fc.property(erosionArb, maxErosionArb, (currentErosion, maxErosion) => {
        const mult = ErosionManager.getDebuffMultiplier(currentErosion, maxErosion);
        expect(mult).toBeGreaterThanOrEqual(0);
        expect(mult).toBeLessThanOrEqual(1);
      }),
      { numRuns: 200 },
    );
  });

  it('entangled debuff is monotonically decreasing as erosion increases', () => {
    fc.assert(
      fc.property(maxErosionArb, (maxErosion) => {
        // Compute the entangled range: 70% to just under 90%
        const lowerBound = Math.ceil(maxErosion * 0.70);
        const upperBound = Math.floor(maxErosion * 0.9) - 1;

        if (lowerBound >= upperBound) return; // skip if range too narrow

        // Sample a few points in the entangled range and verify monotonic decrease
        const points: number[] = [];
        const step = Math.max(1, Math.floor((upperBound - lowerBound) / 5));
        for (let e = lowerBound; e <= upperBound; e += step) {
          points.push(e);
        }
        if (points[points.length - 1] !== upperBound) {
          points.push(upperBound);
        }

        for (let i = 0; i < points.length - 1; i++) {
          const multLow = ErosionManager.getDebuffMultiplier(points[i], maxErosion);
          const multHigh = ErosionManager.getDebuffMultiplier(points[i + 1], maxErosion);
          expect(multLow).toBeGreaterThanOrEqual(multHigh);
        }
      }),
      { numRuns: 200 },
    );
  });
});

// ─── Property 6: 侵蚀值回复不低于零 ───
// Feature: rain-city-necropolis, Property 6: 侵蚀值回复不低于零
// **Validates: Requirements 2.7, 2.8**

describe('Property 6: 侵蚀值回复不低于零', () => {
  let db: Database.Database;
  let playerRepo: PlayerRepository;
  let configManager: ConfigManager;
  let erosionManager: ErosionManager;
  const playerId = 'pbt-player-p6';

  beforeEach(() => {
    db = createTestDatabase();
    playerRepo = new PlayerRepository(db);
    configManager = ConfigManager.getInstance();
    configManager.load();
    erosionManager = new ErosionManager(playerRepo, configManager);

    db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
      playerId, 'pbt_user_p6', 'hash',
    );
    playerRepo.create(playerId);
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  it('recoverErosion always keeps erosion >= 0 and <= original value', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100 }),  // initial erosion (within default max 100)
        fc.integer({ min: 0, max: 1000 }), // recovery minutes
        fc.integer({ min: 1, max: 3 }),     // control room level
        (initialErosion, minutes, controlRoomLevel) => {
          // Reset erosion to the generated value
          playerRepo.update(playerId, { erosion: initialErosion });

          erosionManager.recoverErosion(playerId, minutes, controlRoomLevel);

          const player = playerRepo.findById(playerId)!;
          expect(player.erosion).toBeGreaterThanOrEqual(0);
          expect(player.erosion).toBeLessThanOrEqual(initialErosion);

          // Reset for next iteration
          playerRepo.update(playerId, { erosion: 0 });
        },
      ),
      { numRuns: 100 },
    );
  });

  it('addErosion caps at maxErosion', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 500 }), // amount to add
        (amount) => {
          // Reset erosion to 0
          playerRepo.update(playerId, { erosion: 0 });

          erosionManager.addErosion(playerId, amount);

          const player = playerRepo.findById(playerId)!;
          expect(player.erosion).toBeGreaterThanOrEqual(0);
          expect(player.erosion).toBeLessThanOrEqual(player.max_erosion);
          expect(player.erosion).toBe(Math.min(amount, player.max_erosion));

          // Reset for next iteration
          playerRepo.update(playerId, { erosion: 0 });
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 7: 新角色和首次突破提升侵蚀上限 ───
// Feature: rain-city-necropolis, Property 7: 新角色和首次突破提升侵蚀上限
// **Validates: Requirements 2.9, 2.10**

describe('Property 7: 新角色和首次突破提升侵蚀上限', () => {
  let db: Database.Database;
  let playerRepo: PlayerRepository;
  let configManager: ConfigManager;
  let erosionManager: ErosionManager;
  const playerId = 'pbt-player-p7';

  beforeEach(() => {
    db = createTestDatabase();
    playerRepo = new PlayerRepository(db);
    configManager = ConfigManager.getInstance();
    configManager.load();
    erosionManager = new ErosionManager(playerRepo, configManager);

    db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
      playerId, 'pbt_user_p7', 'hash',
    );
    playerRepo.create(playerId);
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  it('increaseMaxErosion correctly increases max_erosion by the specified amount', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100 }), // increase amount
        (amount) => {
          const before = playerRepo.findById(playerId)!;
          const originalMax = before.max_erosion;

          erosionManager.increaseMaxErosion(playerId, amount);

          const after = playerRepo.findById(playerId)!;
          expect(after.max_erosion).toBe(originalMax + amount);

          // Reset for next iteration
          playerRepo.update(playerId, { max_erosion: 100 });
        },
      ),
      { numRuns: 100 },
    );
  });

  it('new character bonus (+5) and first breakthrough bonus (+5) stack correctly', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10 }), // number of new characters
        fc.integer({ min: 0, max: 10 }), // number of first breakthroughs (capped to characters)
        (newCharCount, breakthroughCount) => {
          // Reset max_erosion
          playerRepo.update(playerId, { max_erosion: 100 });

          const recoveryConfig = configManager.getErosionRecovery();
          const charBonus = recoveryConfig.new_character_max_erosion_bonus; // 5
          const btBonus = recoveryConfig.first_breakthrough_max_erosion_bonus; // 5

          // Simulate gaining new characters
          for (let i = 0; i < newCharCount; i++) {
            erosionManager.increaseMaxErosion(playerId, charBonus);
          }

          // Simulate first breakthroughs (at most as many as characters)
          const actualBreakthroughs = Math.min(breakthroughCount, newCharCount);
          for (let i = 0; i < actualBreakthroughs; i++) {
            erosionManager.increaseMaxErosion(playerId, btBonus);
          }

          const player = playerRepo.findById(playerId)!;
          const expectedMax = 100 + (newCharCount * charBonus) + (actualBreakthroughs * btBonus);
          expect(player.max_erosion).toBe(expectedMax);

          // Reset for next iteration
          playerRepo.update(playerId, { max_erosion: 100 });
        },
      ),
      { numRuns: 100 },
    );
  });
});
