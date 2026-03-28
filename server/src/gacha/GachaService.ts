import type { PullResult, PoolInfo, Rarity } from '@shared/types.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { CharacterRepository } from '../db/repositories/CharacterRepository.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { CodexRepository } from '../db/repositories/CodexRepository.js';
import { GachaLogRepository } from '../db/repositories/GachaLogRepository.js';
import { InventoryService } from '../inventory/InventoryService.js';
import { ErosionManager } from '../erosion/ErosionManager.js';

const RARITY_ORDER: Rarity[] = ['R', 'SR', 'SSR', 'UR'];

function rarityRank(r: Rarity): number {
  return RARITY_ORDER.indexOf(r);
}

export class GachaService {
  constructor(
    private configManager: ConfigManager,
    private characterRepo: CharacterRepository,
    private playerRepo: PlayerRepository,
    private codexRepo: CodexRepository,
    private gachaLogRepo: GachaLogRepository,
    private inventoryService: InventoryService,
    private erosionManager: ErosionManager,
  ) {}

  /**
   * Execute a single pull from the specified pool.
   * @param rng - optional random number generator [0,1) for testing
   */
  async pull(playerId: string, poolId: string, rng: () => number = Math.random): Promise<PullResult> {
    const gachaConfig = this.configManager.getGachaConfig();
    const pool = gachaConfig.pools[poolId];
    if (!pool) {
      throw new Error(`Pool not found: ${poolId}`);
    }

    // 1. Check currency
    const hasEnough = await this.inventoryService.hasEnough(playerId, pool.cost_item, pool.cost_amount);
    if (!hasEnough) {
      throw new Error('Insufficient currency for gacha pull');
    }

    // 2. Deduct currency
    await this.inventoryService.removeItem(playerId, pool.cost_item, pool.cost_amount);

    // 3. Determine rarity (with pity logic for newbie pool)
    let rarity = this.rollRarity(gachaConfig.rarity_weights, rng);

    // Newbie pool pity: on the 20th pull without SSR+, force SSR+
    if (pool.type === 'limited_pulls' && 'pity_at' in pool) {
      const tracker = await this.gachaLogRepo.getNewbiePoolTracker(playerId);
      const currentPullCount = (tracker?.pull_count ?? 0) + 1;
      const gotSsrOrAbove = tracker?.got_ssr_or_above === 1;

      const pityMinRarity = (pool as any).pity_min_rarity as Rarity ?? 'SSR';

      if (!gotSsrOrAbove && rarityRank(rarity) >= rarityRank(pityMinRarity)) {
        // Got SSR+ naturally, update tracker
        await this.gachaLogRepo.updateNewbiePoolTracker(playerId, currentPullCount, true);
      } else if (!gotSsrOrAbove && currentPullCount >= (pool as any).pity_at) {
        // Pity triggered: force SSR+
        rarity = this.rollRarityMinimum(gachaConfig.rarity_weights, pityMinRarity, rng);
        await this.gachaLogRepo.updateNewbiePoolTracker(playerId, currentPullCount, true);
      } else {
        await this.gachaLogRepo.updateNewbiePoolTracker(playerId, currentPullCount, gotSsrOrAbove || rarityRank(rarity) >= rarityRank(pityMinRarity));
      }
    }

    // 4. Pick a random character of that rarity from available_characters
    const characterId = this.pickCharacter(pool.available_characters, rarity, rng);

    // 5. Check if new or duplicate
    const existingChars = await this.characterRepo.findByPlayerId(playerId);
    const isNew = !existingChars.some(c => c.character_template_id === characterId);

    let tokenAwarded: string | undefined;

    if (isNew) {
      // Add character
      await this.characterRepo.create(playerId, characterId);
      // Unlock codex
      await this.codexRepo.unlock(playerId, 'character', characterId);
      // Increase max erosion by 5
      await this.erosionManager.increaseMaxErosion(playerId, 5);
    } else {
      // Duplicate: convert to token
      const tokenId = `token_${rarity}`;
      await this.inventoryService.addItem(playerId, tokenId, 1);
      tokenAwarded = tokenId;
    }

    // 6. Log the pull
    await this.gachaLogRepo.create(playerId, poolId, characterId, rarity, isNew);

    return {
      characterId,
      rarity,
      isNew,
      tokenAwarded,
    };
  }

  /**
   * Return available pool info list.
   */
  async getAvailablePools(): Promise<PoolInfo[]> {
    const gachaConfig = this.configManager.getGachaConfig();
    return Object.entries(gachaConfig.pools).map(([poolId, pool]) => ({
      poolId,
      name: pool.name,
      type: pool.type,
      costItem: pool.cost_item,
      costAmount: pool.cost_amount,
    }));
  }

  /**
   * Roll a rarity based on weighted probabilities.
   */
  private rollRarity(weights: Record<string, number>, rng: () => number): Rarity {
    const totalWeight = Object.values(weights).reduce((sum, w) => sum + w, 0);
    let roll = rng() * totalWeight;

    for (const r of RARITY_ORDER) {
      const w = weights[r] ?? 0;
      roll -= w;
      if (roll < 0) return r;
    }
    // Fallback (should not happen with valid weights)
    return 'R';
  }

  /**
   * Roll a rarity with a minimum floor (for pity).
   * Only considers rarities >= minRarity.
   */
  private rollRarityMinimum(weights: Record<string, number>, minRarity: Rarity, rng: () => number): Rarity {
    const minRank = rarityRank(minRarity);
    const eligible = RARITY_ORDER.filter(r => rarityRank(r) >= minRank);
    const filteredWeights: Record<string, number> = {};
    for (const r of eligible) {
      filteredWeights[r] = weights[r] ?? 0;
    }
    const totalWeight = Object.values(filteredWeights).reduce((sum, w) => sum + w, 0);
    if (totalWeight <= 0) return minRarity;

    let roll = rng() * totalWeight;
    for (const r of eligible) {
      roll -= filteredWeights[r];
      if (roll < 0) return r;
    }
    return minRarity;
  }

  /**
   * Pick a random character of the given rarity from the available list.
   * Falls back to any available character if none match the rarity.
   */
  private pickCharacter(availableCharacters: string[], rarity: Rarity, rng: () => number): string {
    const allChars = this.configManager.getAllCharacters();
    const matching = availableCharacters.filter(cid => {
      const template = allChars[cid];
      return template && template.rarity === rarity;
    });

    if (matching.length > 0) {
      const idx = Math.floor(rng() * matching.length);
      return matching[idx];
    }

    // Fallback: pick any available character
    if (availableCharacters.length > 0) {
      const idx = Math.floor(rng() * availableCharacters.length);
      return availableCharacters[idx];
    }

    throw new Error('No available characters in pool');
  }
}
