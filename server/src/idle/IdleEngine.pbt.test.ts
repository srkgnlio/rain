import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import type Database from 'better-sqlite3';
import { IdleEngine } from './IdleEngine.js';
import { ErosionManager } from '../erosion/ErosionManager.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { BuildingRepository } from '../db/repositories/BuildingRepository.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { createTestDatabase } from '../db/database.js';

// ─── Generators ───

/** elapsedSeconds: 0..200_000 (up to ~55 hours) */
const elapsedSecondsArb = fc.integer({ min: 0, max: 200_000 });

/** chapterCoefficient as integer tenths (1..100) to avoid floating-point issues */
const chapterCoefficientTenthsArb = fc.integer({ min: 1, max: 100 });

/** base rate per second: non-negative integer 0..100 */
const baseRateArb = fc.integer({ min: 0, max: 100 });

/** warehouseBufferHours: 1..24 */
const bufferHoursArb = fc.integer({ min: 1, max: 24 });

/** maxErosion: 1..500 */
const maxErosionArb = fc.integer({ min: 1, max: 500 });

/** Non-soul_shatter erosion pair: erosion percentage strictly < 90% */
const nonSoulShatterArb = fc.integer({ min: 10, max: 500 }).chain((maxE) => {
  // Ensure erosion/maxE < 0.9, i.e. erosion < maxE * 0.9
  const maxErosionVal = Math.floor(maxE * 0.9) - 1;
  if (maxErosionVal < 0) return fc.constant({ erosion: 0, maxErosion: maxE });
  return fc.integer({ min: 0, max: maxErosionVal }).map((e) => ({
    erosion: e,
    maxErosion: maxE,
  }));
});

// ─── Property 8: 挂机收益计算公式正确性 ───
// Feature: rain-city-necropolis, Property 8
// **Validates: Requirements 3.1, 3.4**

describe('Property 8: 挂机收益计算公式正确性', () => {
  it('lingCoins and yiGan match formula: floor(baseRate * coefficient * effectiveSeconds)', () => {
    fc.assert(
      fc.property(
        elapsedSecondsArb,
        chapterCoefficientTenthsArb,
        baseRateArb,
        baseRateArb,
        bufferHoursArb,
        nonSoulShatterArb,
        (elapsed, coeffTenths, baseLing, baseYiGan, bufferHrs, { erosion, maxErosion }) => {
          const coeff = coeffTenths / 10;
          const result = IdleEngine.calculateIdleRewards(
            elapsed, coeff, baseLing, baseYiGan, bufferHrs, erosion, maxErosion,
          );

          const bufferLimitSec = bufferHrs * 3600;
          const effectiveSec = elapsed > bufferLimitSec ? bufferLimitSec : elapsed;

          // Use the same computation path as the implementation to avoid fp divergence
          expect(result.lingCoins).toBe(Math.floor(baseLing * coeff * effectiveSec));
          expect(result.yiGan).toBe(Math.floor(baseYiGan * coeff * effectiveSec));
        },
      ),
      { numRuns: 200 },
    );
  });

  it('soul_shatter tier returns zero for all reward fields', () => {
    fc.assert(
      fc.property(
        elapsedSecondsArb,
        chapterCoefficientTenthsArb,
        baseRateArb,
        baseRateArb,
        bufferHoursArb,
        maxErosionArb,
        (elapsed, coeffTenths, baseLing, baseYiGan, bufferHrs, maxErosion) => {
          const coeff = coeffTenths / 10;
          // Force soul_shatter: erosion >= 90% of maxErosion
          const erosion = Math.ceil(maxErosion * 0.9);

          const result = IdleEngine.calculateIdleRewards(
            elapsed, coeff, baseLing, baseYiGan, bufferHrs, erosion, maxErosion,
          );

          expect(result.lingCoins).toBe(0);
          expect(result.yiGan).toBe(0);
          expect(result.elapsedSeconds).toBe(0);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('all reward values are non-negative integers', () => {
    fc.assert(
      fc.property(
        elapsedSecondsArb,
        chapterCoefficientTenthsArb,
        baseRateArb,
        baseRateArb,
        bufferHoursArb,
        nonSoulShatterArb,
        (elapsed, coeffTenths, baseLing, baseYiGan, bufferHrs, { erosion, maxErosion }) => {
          const coeff = coeffTenths / 10;
          const result = IdleEngine.calculateIdleRewards(
            elapsed, coeff, baseLing, baseYiGan, bufferHrs, erosion, maxErosion,
          );

          expect(result.lingCoins).toBeGreaterThanOrEqual(0);
          expect(result.yiGan).toBeGreaterThanOrEqual(0);
          expect(Number.isInteger(result.lingCoins)).toBe(true);
          expect(Number.isInteger(result.yiGan)).toBe(true);
        },
      ),
      { numRuns: 200 },
    );
  });
});

// ─── Property 9: 挂机缓冲区上限截断 ───
// Feature: rain-city-necropolis, Property 9
// **Validates: Requirements 3.5, 3.6, 3.9**

describe('Property 9: 挂机缓冲区上限截断', () => {
  it('effectiveSeconds is capped at bufferHours * 3600 when elapsed exceeds buffer', () => {
    fc.assert(
      fc.property(
        bufferHoursArb,
        fc.integer({ min: 1, max: 100_000 }), // excess seconds beyond buffer
        nonSoulShatterArb,
        (bufferHrs, excessSec, { erosion, maxErosion }) => {
          const bufferLimitSec = bufferHrs * 3600;
          const elapsed = bufferLimitSec + excessSec;

          const result = IdleEngine.calculateIdleRewards(
            elapsed, 1.0, 10, 5, bufferHrs, erosion, maxErosion,
          );

          expect(result.elapsedSeconds).toBe(bufferLimitSec);
          expect(result.cappedAtBuffer).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('cappedAtBuffer is false when elapsed is within buffer limit', () => {
    fc.assert(
      fc.property(
        bufferHoursArb,
        fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }), // fraction of buffer
        nonSoulShatterArb,
        (bufferHrs, fraction, { erosion, maxErosion }) => {
          const bufferLimitSec = bufferHrs * 3600;
          const elapsed = Math.floor(fraction * bufferLimitSec);

          const result = IdleEngine.calculateIdleRewards(
            elapsed, 1.0, 10, 5, bufferHrs, erosion, maxErosion,
          );

          expect(result.elapsedSeconds).toBe(elapsed);
          expect(result.cappedAtBuffer).toBe(false);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('capped rewards equal exactly the buffer-limit rewards', () => {
    fc.assert(
      fc.property(
        chapterCoefficientTenthsArb,
        baseRateArb,
        baseRateArb,
        bufferHoursArb,
        nonSoulShatterArb,
        (coeffTenths, baseLing, baseYiGan, bufferHrs, { erosion, maxErosion }) => {
          const coeff = coeffTenths / 10;
          const bufferLimitSec = bufferHrs * 3600;
          const excessElapsed = bufferLimitSec + 10_000;

          const cappedResult = IdleEngine.calculateIdleRewards(
            excessElapsed, coeff, baseLing, baseYiGan, bufferHrs, erosion, maxErosion,
          );
          const exactResult = IdleEngine.calculateIdleRewards(
            bufferLimitSec, coeff, baseLing, baseYiGan, bufferHrs, erosion, maxErosion,
          );

          expect(cappedResult.lingCoins).toBe(exactResult.lingCoins);
          expect(cappedResult.yiGan).toBe(exactResult.yiGan);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ─── Property 10: 挂机领取往返一致性 ───
// Feature: rain-city-necropolis, Property 10
// **Validates: Requirements 3.7, 3.8**

describe('Property 10: 挂机领取往返一致性', () => {
  let db: Database.Database;
  let playerRepo: PlayerRepository;
  let buildingRepo: BuildingRepository;
  let configManager: ConfigManager;
  let erosionManager: ErosionManager;
  let engine: IdleEngine;
  const playerId = 'pbt-player-p10';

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
      playerId, 'pbt_idle_user', 'hash',
    );
    playerRepo.create(playerId);

    // Initialize buildings
    buildingRepo.create(playerId, 'warehouse', 1);
    buildingRepo.create(playerId, 'control_room', 1);
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  it('player resources increase by exactly the calculated rewards', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 60, max: 28800 }), // seconds ago for last_claim_ts (1 min to 8 hrs)
        fc.integer({ min: 0, max: 500 }),     // initial ling_coins
        fc.integer({ min: 0, max: 500 }),     // initial yi_gan
        (secondsAgo, initLing, initYiGan) => {
          const now = Math.floor(Date.now() / 1000);
          playerRepo.update(playerId, {
            ling_coins: initLing,
            yi_gan: initYiGan,
            erosion: 0,
            last_claim_ts: now - secondsAgo,
            highest_chapter: 1,
          });

          const result = engine.claimRewards(playerId);

          const playerAfter = playerRepo.findById(playerId)!;
          expect(playerAfter.ling_coins).toBe(initLing + result.lingCoins);
          expect(playerAfter.yi_gan).toBe(initYiGan + result.yiGan);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('lastClaimTs is updated to approximately current time after claim', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 60, max: 7200 }), // seconds ago
        (secondsAgo) => {
          const now = Math.floor(Date.now() / 1000);
          playerRepo.update(playerId, {
            erosion: 0,
            last_claim_ts: now - secondsAgo,
            highest_chapter: 1,
          });

          const beforeClaim = Math.floor(Date.now() / 1000);
          engine.claimRewards(playerId);
          const afterClaim = Math.floor(Date.now() / 1000);

          const player = playerRepo.findById(playerId)!;
          expect(player.last_claim_ts).toBeGreaterThanOrEqual(beforeClaim);
          expect(player.last_claim_ts).toBeLessThanOrEqual(afterClaim);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('erosion decreases or stays the same after claim with elapsed time', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 120, max: 7200 }), // at least 2 minutes for recovery to kick in
        fc.integer({ min: 10, max: 80 }),     // initial erosion (non-soul_shatter with max 100)
        (secondsAgo, initErosion) => {
          const now = Math.floor(Date.now() / 1000);
          playerRepo.update(playerId, {
            erosion: initErosion,
            max_erosion: 100,
            last_claim_ts: now - secondsAgo,
            highest_chapter: 1,
          });

          engine.claimRewards(playerId);

          const playerAfter = playerRepo.findById(playerId)!;
          expect(playerAfter.erosion).toBeLessThanOrEqual(initErosion);
          expect(playerAfter.erosion).toBeGreaterThanOrEqual(0);
        },
      ),
      { numRuns: 100 },
    );
  });
});
