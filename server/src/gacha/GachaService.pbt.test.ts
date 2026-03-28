import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import type Database from 'better-sqlite3';
import { GachaService } from './GachaService.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { CharacterRepository } from '../db/repositories/CharacterRepository.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { CodexRepository } from '../db/repositories/CodexRepository.js';
import { GachaLogRepository } from '../db/repositories/GachaLogRepository.js';
import { InventoryRepository } from '../db/repositories/InventoryRepository.js';
import { InventoryService } from '../inventory/InventoryService.js';
import { ErosionManager } from '../erosion/ErosionManager.js';
import { createTestDatabase } from '../db/database.js';
import type { Rarity } from '@shared/types.js';

// ─── Helpers ───

const RARITY_ORDER: Rarity[] = ['R', 'SR', 'SSR', 'UR'];

function rarityRank(r: Rarity): number {
  return RARITY_ORDER.indexOf(r);
}

/** RNG arbitrary that produces values in [0, 1) */
const rngValueArb = fc.double({ min: 0, max: 0.9999999, noNaN: true });

// ─── Shared setup ───

function createFullSetup() {
  const db = createTestDatabase();
  const playerRepo = new PlayerRepository(db);
  const characterRepo = new CharacterRepository(db);
  const codexRepo = new CodexRepository(db);
  const gachaLogRepo = new GachaLogRepository(db);
  const inventoryRepo = new InventoryRepository(db);
  const inventoryService = new InventoryService(inventoryRepo);

  ConfigManager.resetInstance();
  const configManager = ConfigManager.getInstance();
  configManager.load();

  const erosionManager = new ErosionManager(playerRepo, configManager);
  const service = new GachaService(
    configManager, characterRepo, playerRepo, codexRepo,
    gachaLogRepo, inventoryService, erosionManager,
  );

  return {
    db, playerRepo, characterRepo, codexRepo, gachaLogRepo,
    inventoryRepo, inventoryService, configManager, erosionManager, service,
  };
}

let playerCounter = 0;

function createPlayer(
  db: Database.Database,
  inventoryService: InventoryService,
  tickets: number,
): string {
  const playerId = `pbt-gacha-${++playerCounter}`;
  db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
    playerId, `user_${playerId}`, 'hash',
  );
  db.prepare(
    'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, 0, 100, 1000, 500, 1, 1, 1, ?)',
  ).run(playerId, Math.floor(Date.now() / 1000));
  if (tickets > 0) {
    inventoryService.addItem(playerId, 'item_normal_gacha_ticket', tickets);
  }
  return playerId;
}

// ─── Property 14: 抽卡结果来自卡池 ───
// **Validates: Requirements 5.3**

describe('Property 14: 抽卡结果来自卡池', () => {
  let db: Database.Database;
  let setup: ReturnType<typeof createFullSetup>;

  beforeEach(() => {
    setup = createFullSetup();
    db = setup.db;
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  it('for any rng value, the pulled character is from the pool available_characters list', async () => {
    const gachaConfig = setup.configManager.getGachaConfig();
    const pool = gachaConfig.pools['standard'];
    const allChars = setup.configManager.getAllCharacters();

    await fc.assert(
      fc.asyncProperty(rngValueArb, async (rngVal) => {
        const playerId = createPlayer(db, setup.inventoryService, 10);
        const result = await setup.service.pull(playerId, 'standard', () => rngVal);

        // Character must be in the pool's available_characters
        expect(pool.available_characters).toContain(result.characterId);

        // Character template must exist
        const template = allChars[result.characterId];
        expect(template).toBeDefined();

        // If a character of the rolled rarity exists in the pool, the template rarity must match
        const charsOfRolledRarity = pool.available_characters.filter(
          cid => allChars[cid]?.rarity === result.rarity,
        );
        if (charsOfRolledRarity.length > 0) {
          expect(template.rarity).toBe(result.rarity);
        }
        // Otherwise fallback is used — character is still from the pool (verified above)
      }),
      { numRuns: 100 },
    );
  });
});

// ─── Property 15: 重复角色转化为信物 ───
// **Validates: Requirements 5.4**

describe('Property 15: 重复角色转化为信物', () => {
  let db: Database.Database;
  let setup: ReturnType<typeof createFullSetup>;

  beforeEach(() => {
    setup = createFullSetup();
    db = setup.db;
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  it('pulling a character you already own gives a token of the corresponding rarity', async () => {
    await fc.assert(
      fc.asyncProperty(rngValueArb, async (rngVal) => {
        // Fresh player per iteration to avoid cross-iteration state
        const playerId = createPlayer(db, setup.inventoryService, 10);
        const rng = () => rngVal;

        // First pull — should be new
        const first = await setup.service.pull(playerId, 'standard', rng);
        expect(first.isNew).toBe(true);
        expect(first.tokenAwarded).toBeUndefined();

        // Second pull with same rng — same character, should be duplicate
        const second = await setup.service.pull(playerId, 'standard', rng);
        expect(second.characterId).toBe(first.characterId);
        expect(second.isNew).toBe(false);

        // Token should be token_<rarity>
        const expectedToken = `token_${second.rarity}`;
        expect(second.tokenAwarded).toBe(expectedToken);

        // Token should exist in inventory
        const tokenQty = setup.inventoryService.getItemQuantity(playerId, expectedToken);
        expect(tokenQty).toBeGreaterThanOrEqual(1);
      }),
      { numRuns: 100 },
    );
  });
});

// ─── Property 16: 新手卡池20抽保底 ───
// **Validates: Requirements 5.5**

describe('Property 16: 新手卡池20抽保底', () => {
  let db: Database.Database;
  let setup: ReturnType<typeof createFullSetup>;

  beforeEach(() => {
    setup = createFullSetup();
    db = setup.db;
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  it('after 20 pulls on newbie pool with rng always giving R, the 20th pull is SSR+', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constant(null), async () => {
        // Fresh player per iteration — newbie tracker is per-player
        const playerId = createPlayer(db, setup.inventoryService, 50);
        const alwaysR = () => 0.0;
        const results: Rarity[] = [];

        for (let i = 0; i < 20; i++) {
          const result = await setup.service.pull(playerId, 'newbie', alwaysR);
          results.push(result.rarity);
        }

        // At least one result must be SSR or UR (pity guarantees at pull 20)
        const hasSSRPlus = results.some(r => rarityRank(r) >= rarityRank('SSR'));
        expect(hasSSRPlus).toBe(true);

        // Specifically, the 20th pull should be SSR+
        expect(rarityRank(results[19])).toBeGreaterThanOrEqual(rarityRank('SSR'));
      }),
      { numRuns: 100 },
    );
  });
});

// ─── Property 17: 抽卡日志完整性 ───
// **Validates: Requirements 5.6**

describe('Property 17: 抽卡日志完整性', () => {
  let db: Database.Database;
  let setup: ReturnType<typeof createFullSetup>;

  beforeEach(() => {
    setup = createFullSetup();
    db = setup.db;
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  it('every pull creates a gacha_log entry with correct player_id, pool_id, character_id', async () => {
    const poolIdArb = fc.constantFrom('standard', 'newbie');

    await fc.assert(
      fc.asyncProperty(rngValueArb, poolIdArb, async (rngVal, poolId) => {
        const playerId = createPlayer(db, setup.inventoryService, 10);

        const logsBefore = db.prepare(
          'SELECT COUNT(*) as cnt FROM gacha_logs WHERE player_id = ?'
        ).get(playerId) as { cnt: number };

        const result = await setup.service.pull(playerId, poolId, () => rngVal);

        const logsAfter = db.prepare(
          'SELECT COUNT(*) as cnt FROM gacha_logs WHERE player_id = ?'
        ).get(playerId) as { cnt: number };

        // Exactly one new log entry
        expect(logsAfter.cnt).toBe(logsBefore.cnt + 1);

        // Verify the latest log entry
        const latestLog = db.prepare(
          'SELECT * FROM gacha_logs WHERE player_id = ? ORDER BY rowid DESC LIMIT 1'
        ).get(playerId) as any;

        expect(latestLog.player_id).toBe(playerId);
        expect(latestLog.pool_id).toBe(poolId);
        expect(latestLog.result_character_id).toBe(result.characterId);
        expect(latestLog.result_rarity).toBe(result.rarity);
      }),
      { numRuns: 100 },
    );
  });
});

// ─── Property 18: 货币不足时拒绝抽卡 ───
// **Validates: Requirements 5.7**

describe('Property 18: 货币不足时拒绝抽卡', () => {
  let db: Database.Database;
  let setup: ReturnType<typeof createFullSetup>;

  beforeEach(() => {
    setup = createFullSetup();
    db = setup.db;
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  it('pull with 0 currency throws error, no state changes', async () => {
    await fc.assert(
      fc.asyncProperty(rngValueArb, async (rngVal) => {
        // Player with 0 tickets
        const playerId = createPlayer(db, setup.inventoryService, 0);

        // Snapshot state before
        const playerBefore = setup.playerRepo.findById(playerId)!;
        const charsBefore = setup.characterRepo.findByPlayerId(playerId);
        const logsBefore = db.prepare(
          'SELECT COUNT(*) as cnt FROM gacha_logs WHERE player_id = ?'
        ).get(playerId) as { cnt: number };
        const ticketsBefore = setup.inventoryService.getItemQuantity(playerId, 'item_normal_gacha_ticket');

        // Pull should throw
        await expect(
          setup.service.pull(playerId, 'standard', () => rngVal)
        ).rejects.toThrow('Insufficient currency for gacha pull');

        // Verify no state changes
        const playerAfter = setup.playerRepo.findById(playerId)!;
        expect(playerAfter.erosion).toBe(playerBefore.erosion);
        expect(playerAfter.max_erosion).toBe(playerBefore.max_erosion);

        const charsAfter = setup.characterRepo.findByPlayerId(playerId);
        expect(charsAfter.length).toBe(charsBefore.length);

        const logsAfter = db.prepare(
          'SELECT COUNT(*) as cnt FROM gacha_logs WHERE player_id = ?'
        ).get(playerId) as { cnt: number };
        expect(logsAfter.cnt).toBe(logsBefore.cnt);

        const ticketsAfter = setup.inventoryService.getItemQuantity(playerId, 'item_normal_gacha_ticket');
        expect(ticketsAfter).toBe(ticketsBefore);
      }),
      { numRuns: 100 },
    );
  });
});
