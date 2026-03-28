import type { CharacterStats, BreakthroughStage } from '@shared/types.js';
import { CharacterRepository } from '../db/repositories/CharacterRepository.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { ErosionManager } from '../erosion/ErosionManager.js';
import { InventoryService } from '../inventory/InventoryService.js';

/**
 * 角色管理器（CharacterManager）
 * 负责角色属性计算、升级和突破
 */
export class CharacterManager {
  constructor(
    private characterRepo: CharacterRepository,
    private playerRepo: PlayerRepository,
    private configManager: ConfigManager,
    private erosionManager: ErosionManager,
    private inventoryService: InventoryService,
  ) {}

  /**
   * 计算角色基础属性：stat = base_stat + level × growth_rate
   */
  getCharacterStats(characterTemplateId: string, level: number): CharacterStats {
    const template = this.configManager.getCharacter(characterTemplateId);
    if (!template) {
      throw new Error(`Unknown character template: ${characterTemplateId}`);
    }

    return {
      hp: template.base_hp + level * template.growth_hp,
      atk: template.base_atk + level * template.growth_atk,
      def: template.base_def + level * template.growth_def,
    };
  }

  /**
   * 计算有效属性：基础属性 × 侵蚀减益系数
   */
  getEffectiveStats(
    characterTemplateId: string,
    level: number,
    erosion: number,
    maxErosion: number,
  ): CharacterStats {
    const baseStats = this.getCharacterStats(characterTemplateId, level);
    const multiplier = ErosionManager.getDebuffMultiplier(erosion, maxErosion);

    return {
      hp: baseStats.hp * multiplier,
      atk: baseStats.atk * multiplier,
      def: baseStats.def * multiplier,
    };
  }

  /**
   * 角色升级：验证资源充足和未达等级上限，扣除异感和灵币，等级+1
   */
  async levelUp(playerId: string, characterId: string): Promise<void> {
    const character = await this.characterRepo.findById(characterId);
    if (!character) {
      throw new Error(`Character not found: ${characterId}`);
    }
    if (character.player_id !== playerId) {
      throw new Error(`Character does not belong to player`);
    }

    const template = this.configManager.getCharacter(character.character_template_id);
    if (!template) {
      throw new Error(`Unknown character template: ${character.character_template_id}`);
    }

    const progression = this.configManager.getCharacterProgression();
    const stage = character.breakthrough_stage as BreakthroughStage;

    // Check level cap based on breakthrough stage
    const levelCap = progression.level_caps[stage];
    if (character.level >= levelCap) {
      throw new Error(
        `Character at level cap ${levelCap} for stage ${stage}. Breakthrough required.`,
      );
    }

    // Calculate cost based on rarity
    const rarity = template.rarity as 'R' | 'SR' | 'SSR' | 'UR';
    const costConfig = progression.level_up_costs[rarity];
    if (!costConfig) {
      throw new Error(`No level up cost config for rarity: ${rarity}`);
    }
    const yiGanCost = costConfig.yi_gan_base + costConfig.yi_gan_per_level * character.level;
    const lingCoinCost = costConfig.ling_coin_base + costConfig.ling_coin_per_level * character.level;

    // Verify player has enough resources
    const player = await this.playerRepo.findById(playerId);
    if (!player) {
      throw new Error(`Player not found: ${playerId}`);
    }

    if (player.yi_gan < yiGanCost) {
      throw new Error(
        `Insufficient yi_gan: have ${player.yi_gan}, need ${yiGanCost}`,
      );
    }
    if (player.ling_coins < lingCoinCost) {
      throw new Error(
        `Insufficient ling_coins: have ${player.ling_coins}, need ${lingCoinCost}`,
      );
    }

    // Deduct resources
    await this.playerRepo.updateResources(playerId, -lingCoinCost, -yiGanCost);

    // Increment level
    await this.characterRepo.updateLevel(characterId, character.level + 1);
  }

  /**
   * 角色突破：验证达到阶段上限且材料充足，提升突破阶段
   * 首次突破至通感时调用 ErosionManager.increaseMaxErosion()
   */
  async breakthrough(playerId: string, characterId: string): Promise<void> {
    const character = await this.characterRepo.findById(characterId);
    if (!character) {
      throw new Error(`Character not found: ${characterId}`);
    }
    if (character.player_id !== playerId) {
      throw new Error(`Character does not belong to player`);
    }

    const progression = this.configManager.getCharacterProgression();
    const stage = character.breakthrough_stage as BreakthroughStage;

    // Determine next stage and cost key
    let nextStage: BreakthroughStage;
    let costKey: 'to_tongan' | 'to_immortal';

    switch (stage) {
      case 'fanqu':
        nextStage = 'tongan';
        costKey = 'to_tongan';
        break;
      case 'tongan':
        nextStage = 'immortal';
        costKey = 'to_immortal';
        break;
      case 'immortal':
        throw new Error('Character is already at max breakthrough stage');
      default:
        throw new Error(`Unknown breakthrough stage: ${stage}`);
    }

    // Verify character is at stage level cap
    const requiredLevel = progression.breakthrough_costs[costKey].required_level;
    if (character.level < requiredLevel) {
      throw new Error(
        `Character must be level ${requiredLevel} to breakthrough. Current level: ${character.level}`,
      );
    }

    // Check breakthrough material costs
    const costs = progression.breakthrough_costs[costKey].cost;
    const player = await this.playerRepo.findById(playerId);
    if (!player) {
      throw new Error(`Player not found: ${playerId}`);
    }

    // Check ling_coins cost if present
    if (costs.ling_coins && costs.ling_coins > 0) {
      if (player.ling_coins < costs.ling_coins) {
        throw new Error(
          `Insufficient ling_coins: have ${player.ling_coins}, need ${costs.ling_coins}`,
        );
      }
    }

    // Check item costs
    for (const [itemId, quantity] of Object.entries(costs)) {
      if (itemId === 'ling_coins') continue;
      if (quantity > 0 && !(await this.inventoryService.hasEnough(playerId, itemId, quantity))) {
        const current = await this.inventoryService.getItemQuantity(playerId, itemId);
        throw new Error(
          `Insufficient item ${itemId}: have ${current}, need ${quantity}`,
        );
      }
    }

    // Deduct ling_coins
    if (costs.ling_coins && costs.ling_coins > 0) {
      await this.playerRepo.updateResources(playerId, -costs.ling_coins, 0);
    }

    // Deduct items
    for (const [itemId, quantity] of Object.entries(costs)) {
      if (itemId === 'ling_coins') continue;
      if (quantity > 0) {
        await this.inventoryService.removeItem(playerId, itemId, quantity);
      }
    }

    // Update breakthrough stage
    const isFirstBreakthrough = stage === 'fanqu';
    await this.characterRepo.updateBreakthroughStage(characterId, nextStage, isFirstBreakthrough);

    // First breakthrough to tongan: increase max erosion
    if (nextStage === 'tongan' && !character.is_first_breakthrough) {
      await this.erosionManager.increaseMaxErosion(playerId, 5);
    }
  }
}
