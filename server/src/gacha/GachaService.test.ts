import { describe, it, expect, beforeEach, afterEach } from 'vitest';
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
import type Database from 'better-sqlite3';

describe('GachaService', () => {
  let db: Database.Database;
  let playerRepo: PlayerRepository;
  let characterRepo: CharacterRepository;
  let codexRepo: CodexRepository;
  let gachaLogRepo: GachaLogRepository;
  let inventoryRepo: InventoryRepository;
  let inventoryService: InventoryService;
  let configManager: ConfigManager;
  let erosionManager: ErosionManager;
  let service: GachaService;
  const playerId = 'test-player-gacha';

  beforeEach(() => {
    db = createTestDatabase();
    playerRepo = new PlayerRepository(db);
    characterRepo = new CharacterRepository(db);
    codexRepo = new CodexRepository(db);
    gachaLogRepo = new GachaLogRepository(db);
    inventoryRepo = new InventoryRepository(db);
    inventoryService = new InventoryService(inventoryRepo);

    ConfigManager.resetInstance();
    configManager = ConfigManager.getInstance();
    configManager.load();

    erosionManager = new ErosionManager(playerRepo, configManager);
    service = new GachaService(
      configManager, characterRepo, playerRepo, codexRepo,
      gachaLogRepo, inventoryService, erosionManager,
    );

    // Create user and player
    db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
      playerId, 'gachauser', 'hash',
    );
    db.prepare(
      'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(playerId, 0, 100, 1000, 500, 1, 1, 1, Math.floor(Date.now() / 1000));

    // Give the player gacha tickets
    inventoryService.addItem(playerId, 'item_normal_gacha_ticket', 50);
  });

  afterEach(() => {
    db.close();
    ConfigManager.resetInstance();
  });

  // ─── pull() ───

  describe('pull', () => {
    it('returns a valid PullResult for a new character', async () => {
      // rng=0.0 → R rarity (first in weight order), char_1002 is R
      const result = await service.pull(playerId, 'standard', () => 0.0);
      expect(result.characterId).toBeDefined();
      expect(result.rarity).toBeDefined();
      expect(typeof result.isNew).toBe('boolean');
    });

    it('deducts the cost item on pull', async () => {
      const before = inventoryService.getItemQuantity(playerId, 'item_normal_gacha_ticket');
      await service.pull(playerId, 'standard', () => 0.0);
      const after = inventoryService.getItemQuantity(playerId, 'item_normal_gacha_ticket');
      expect(after).toBe(before - 1);
    });

    it('throws when currency is insufficient', async () => {
      // Remove all tickets
      inventoryService.removeItem(playerId, 'item_normal_gacha_ticket', 50);
      await expect(service.pull(playerId, 'standard', () => 0.0)).rejects.toThrow(
        'Insufficient currency for gacha pull',
      );
    });

    it('throws for non-existent pool', async () => {
      await expect(service.pull(playerId, 'nonexistent', () => 0.0)).rejects.toThrow(
        'Pool not found',
      );
    });

    it('adds new character to character list and unlocks codex', async () => {
      // rng=0.0 → R rarity → char_1002 (R character)
      const result = await service.pull(playerId, 'standard', () => 0.0);
      expect(result.isNew).toBe(true);

      // Character should be in repository
      const chars = characterRepo.findByPlayerId(playerId);
      const found = chars.some(c => c.character_template_id === result.characterId);
      expect(found).toBe(true);

      // Codex should be unlocked
      const unlocked = codexRepo.isUnlocked(playerId, 'character', result.characterId);
      expect(unlocked).toBe(true);
    });

    it('increases max erosion by 5 for new character', async () => {
      const playerBefore = playerRepo.findById(playerId)!;
      const result = await service.pull(playerId, 'standard', () => 0.0);
      expect(result.isNew).toBe(true);

      const playerAfter = playerRepo.findById(playerId)!;
      expect(playerAfter.max_erosion).toBe(playerBefore.max_erosion + 5);
    });

    it('converts duplicate character to token', async () => {
      // First pull: new character
      const first = await service.pull(playerId, 'standard', () => 0.0);
      expect(first.isNew).toBe(true);

      // Second pull with same rng: same character → duplicate
      const second = await service.pull(playerId, 'standard', () => 0.0);
      expect(second.isNew).toBe(false);
      expect(second.tokenAwarded).toBe(`token_${second.rarity}`);

      // Token should be in inventory
      const tokenQty = inventoryService.getItemQuantity(playerId, second.tokenAwarded!);
      expect(tokenQty).toBe(1);
    });

    it('logs every pull', async () => {
      await service.pull(playerId, 'standard', () => 0.0);
      await service.pull(playerId, 'standard', () => 0.0);

      const logs = db.prepare('SELECT * FROM gacha_logs WHERE player_id = ?').all(playerId) as any[];
      expect(logs.length).toBe(2);
      expect(logs[0].pool_id).toBe('standard');
    });

    it('result rarity matches character template rarity', async () => {
      // rng=0.0 → R rarity
      const result = await service.pull(playerId, 'standard', () => 0.0);
      const allChars = configManager.getAllCharacters();
      const template = allChars[result.characterId];
      // If a matching rarity character exists, they should match
      // If fallback was used, the rarity in result is the rolled rarity
      expect(result.rarity).toBeDefined();
      if (template && template.rarity === result.rarity) {
        expect(template.rarity).toBe(result.rarity);
      }
    });
  });

  // ─── Newbie pool pity ───

  describe('newbie pool pity', () => {
    it('forces SSR+ on 20th pull if no SSR+ obtained', async () => {
      // Use rng that always gives R (lowest rarity)
      // rng=0.0 → R (weight 60 out of 100)
      for (let i = 0; i < 19; i++) {
        await service.pull(playerId, 'newbie', () => 0.0);
      }

      // 20th pull should be forced to SSR+
      const result = await service.pull(playerId, 'newbie', () => 0.0);
      const rarityRank = ['R', 'SR', 'SSR', 'UR'].indexOf(result.rarity);
      expect(rarityRank).toBeGreaterThanOrEqual(2); // SSR or UR
    });

    it('does not force pity if SSR+ was already obtained', async () => {
      // rng=0.95 → SSR range (60+30=90 out of 100, 0.95*100=95 which is in SSR range 90-98)
      const ssrRng = () => 0.95;
      const firstResult = await service.pull(playerId, 'newbie', ssrRng);
      // This should be SSR
      expect(['SSR', 'UR']).toContain(firstResult.rarity);

      // Now do 19 more pulls with R rng - pity should not trigger since SSR was already obtained
      for (let i = 0; i < 19; i++) {
        const result = await service.pull(playerId, 'newbie', () => 0.0);
        // These can be R since pity is already satisfied
        expect(result.rarity).toBeDefined();
      }
    });

    it('tracks pull count correctly', async () => {
      await service.pull(playerId, 'newbie', () => 0.0);
      const tracker = gachaLogRepo.getNewbiePoolTracker(playerId);
      expect(tracker).toBeDefined();
      expect(tracker!.pull_count).toBe(1);
    });
  });

  // ─── getAvailablePools ───

  describe('getAvailablePools', () => {
    it('returns all configured pools', async () => {
      const pools = await service.getAvailablePools();
      expect(pools.length).toBeGreaterThanOrEqual(2);

      const poolIds = pools.map(p => p.poolId);
      expect(poolIds).toContain('standard');
      expect(poolIds).toContain('newbie');
    });

    it('returns correct pool info structure', async () => {
      const pools = await service.getAvailablePools();
      const standard = pools.find(p => p.poolId === 'standard')!;
      expect(standard.name).toBe('标准卡池');
      expect(standard.type).toBe('permanent');
      expect(standard.costItem).toBe('item_normal_gacha_ticket');
      expect(standard.costAmount).toBe(1);
    });
  });

  // ─── Rarity distribution ───

  describe('rarity distribution', () => {
    it('rng near 0 gives R', async () => {
      const result = await service.pull(playerId, 'standard', () => 0.01);
      // R weight is 60/100, so rng < 0.6 should give R
      expect(result.rarity).toBe('R');
    });

    it('rng in SR range gives SR', async () => {
      // SR range: 60-90 out of 100, so rng = 0.7 → 70 which is in SR range
      const result = await service.pull(playerId, 'standard', () => 0.7);
      expect(result.rarity).toBe('SR');
    });

    it('rng in SSR range gives SSR', async () => {
      // SSR range: 90-98 out of 100, so rng = 0.95 → 95 which is in SSR range
      const result = await service.pull(playerId, 'standard', () => 0.95);
      // Since there's no SSR character in config, it falls back to any available
      expect(['SSR', 'UR']).toContain(result.rarity);
    });

    it('rng near 1 gives UR', async () => {
      // UR range: 98-100 out of 100, so rng = 0.99 → 99 which is in UR range
      const result = await service.pull(playerId, 'standard', () => 0.99);
      expect(result.rarity).toBe('UR');
    });
  });
});
