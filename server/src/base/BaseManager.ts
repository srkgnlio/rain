import type { BuildingEffect } from '@shared/types.js';
import { BuildingRepository } from '../db/repositories/BuildingRepository.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { ConfigManager } from '../config/ConfigManager.js';

/**
 * 基建管理器（BaseManager）
 * 负责庇护所建筑升级和效果计算
 */
export class BaseManager {
  constructor(
    private buildingRepo: BuildingRepository,
    private playerRepo: PlayerRepository,
    private configManager: ConfigManager
  ) {}

  /**
   * 升级建筑：验证资源充足，扣除资源，提升建筑等级
   */
  async upgradeBuilding(playerId: string, buildingId: string): Promise<void> {
    const buildingConfig = this.configManager.getBuilding(buildingId);
    if (!buildingConfig) {
      throw new Error(`Unknown building: ${buildingId}`);
    }

    const currentLevel = await this.getBuildingLevel(playerId, buildingId);
    const nextLevel = currentLevel + 1;

    // Check max level
    const maxLevel = buildingConfig.max_level > 0
      ? buildingConfig.max_level
      : Object.keys(buildingConfig.levels).length;

    if (currentLevel >= maxLevel) {
      throw new Error(`Building ${buildingId} is already at max level ${maxLevel}`);
    }

    // Get next level config for upgrade cost
    const nextLevelConfig = buildingConfig.levels[String(nextLevel)];
    if (!nextLevelConfig) {
      throw new Error(`No config found for building ${buildingId} level ${nextLevel}`);
    }

    const upgradeCost = nextLevelConfig.upgrade_cost.ling_coins;

    // Verify player has enough resources
    const player = await this.playerRepo.findById(playerId);
    if (!player) {
      throw new Error(`Player not found: ${playerId}`);
    }

    if (player.ling_coins < upgradeCost) {
      throw new Error(
        `Insufficient ling_coins: have ${player.ling_coins}, need ${upgradeCost}`
      );
    }

    // Deduct resources
    await this.playerRepo.updateResources(playerId, -upgradeCost, 0);

    // Increment building level
    await this.buildingRepo.updateLevel(playerId, buildingId, nextLevel);
  }

  /**
   * 获取建筑当前等级
   */
  async getBuildingLevel(playerId: string, buildingId: string): Promise<number> {
    const buildings = await this.buildingRepo.findByPlayerId(playerId);
    const building = buildings.find((b) => b.building_id === buildingId);
    return building ? building.level : 0;
  }

  /**
   * 获取建筑在指定等级的效果
   */
  getBuildingEffect(buildingId: string, level: number): BuildingEffect {
    const buildingConfig = this.configManager.getBuilding(buildingId);
    if (!buildingConfig) {
      throw new Error(`Unknown building: ${buildingId}`);
    }

    const levelConfig = buildingConfig.levels[String(level)];
    if (!levelConfig) {
      throw new Error(`No config for building ${buildingId} at level ${level}`);
    }

    // Cast levelConfig to any to access building-specific fields (passthrough schema)
    const cfg = levelConfig as Record<string, unknown>;

    switch (buildingId) {
      case 'control_room':
        return {
          type: 'control_room',
          erosionRecoveryPerMin: cfg.erosion_recovery_per_min as number,
        };
      case 'warehouse':
        return {
          type: 'warehouse',
          afkBufferHours: cfg.afk_buffer_hours as number,
        };
      case 'training_room':
        return {
          type: 'training_room',
          idleExpPerHour: cfg.idle_exp_per_hour as number,
        };
      case 'alchemy_lab':
        return {
          type: 'alchemy_lab',
          recipesUnlocked: cfg.recipes_unlocked as string[],
        };
      case 'research_lab':
        return {
          type: 'research_lab',
          enhanceMaxLevel: cfg.enhance_max_level as number,
        };
      default:
        throw new Error(`Unknown building type: ${buildingId}`);
    }
  }
}
