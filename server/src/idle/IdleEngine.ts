import type { IdleResult } from '@shared/types.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { BuildingRepository } from '../db/repositories/BuildingRepository.js';
import { ErosionManager } from '../erosion/ErosionManager.js';

/**
 * 挂机引擎（IdleEngine）
 * 负责挂机资源产出计算和离线收益结算
 */
export class IdleEngine {
  constructor(
    private playerRepo: PlayerRepository,
    private buildingRepo: BuildingRepository,
    private configManager: ConfigManager,
    private erosionManager: ErosionManager,
  ) {}

  /**
   * 纯函数：计算挂机收益
   * 收益 = 基础收益 × 章节系数 × 经过秒数
   * 魂殇时返回零；超过缓冲区上限时截断
   */
  static calculateIdleRewards(
    elapsedSeconds: number,
    chapterCoefficient: number,
    baseLingCoinsPerSec: number,
    baseYiGanPerSec: number,
    warehouseBufferHours: number,
    erosion: number,
    maxErosion: number,
  ): IdleResult {
    // 魂殇档位：暂停所有挂机产出
    if (ErosionManager.isAfkPaused(erosion, maxErosion)) {
      return { lingCoins: 0, yiGan: 0, elapsedSeconds: 0, cappedAtBuffer: false };
    }

    const bufferLimitSeconds = warehouseBufferHours * 3600;
    const cappedAtBuffer = elapsedSeconds > bufferLimitSeconds;
    const effectiveSeconds = cappedAtBuffer ? bufferLimitSeconds : elapsedSeconds;

    const lingCoins = Math.floor(baseLingCoinsPerSec * chapterCoefficient * effectiveSeconds);
    const yiGan = Math.floor(baseYiGanPerSec * chapterCoefficient * effectiveSeconds);

    return {
      lingCoins,
      yiGan,
      elapsedSeconds: effectiveSeconds,
      cappedAtBuffer,
    };
  }

  /**
   * 领取挂机收益：计算离线收益，更新玩家资源，更新 lastClaimTs，计算侵蚀回复
   */
  async claimRewards(playerId: string): Promise<IdleResult> {
    const player = await this.playerRepo.findById(playerId);
    if (!player) throw new Error(`Player not found: ${playerId}`);

    const now = Math.floor(Date.now() / 1000);
    const elapsedSeconds = Math.max(0, now - player.last_claim_ts);

    // 获取章节配置（基于最高通关章节，最低为 chapter_1）
    const chapterKey = player.highest_chapter > 0
      ? `chapter_${player.highest_chapter}`
      : 'chapter_1';
    const chapterConfig = this.configManager.getChapter(chapterKey);
    if (!chapterConfig) throw new Error(`Chapter config not found: ${chapterKey}`);

    // 获取仓库等级以确定缓冲区上限
    const warehouseLevel = await this.getWarehouseLevel(playerId);
    const warehouseEffect = warehouseLevel > 0
      ? this.getWarehouseBufferHours(warehouseLevel)
      : 8; // 默认 8 小时

    // 计算挂机收益
    const result = IdleEngine.calculateIdleRewards(
      elapsedSeconds,
      chapterConfig.chapter_coefficient,
      chapterConfig.base_ling_coins_per_sec,
      chapterConfig.base_yi_gan_per_sec,
      warehouseEffect,
      player.erosion,
      player.max_erosion,
    );

    // 更新玩家资源
    if (result.lingCoins > 0 || result.yiGan > 0) {
      await this.playerRepo.updateResources(playerId, result.lingCoins, result.yiGan);
    }

    // 更新 lastClaimTs
    await this.playerRepo.update(playerId, { last_claim_ts: now });

    // 计算侵蚀回复（基于经过的分钟数）
    const elapsedMinutes = Math.floor(result.elapsedSeconds / 60);
    if (elapsedMinutes > 0) {
      const controlRoomLevel = await this.getControlRoomLevel(playerId);
      await this.erosionManager.recoverErosion(playerId, elapsedMinutes, controlRoomLevel);
    }

    return result;
  }

  private async getWarehouseLevel(playerId: string): Promise<number> {
    const buildings = await this.buildingRepo.findByPlayerId(playerId);
    const warehouse = buildings.find(b => b.building_id === 'warehouse');
    return warehouse ? warehouse.level : 0;
  }

  private async getControlRoomLevel(playerId: string): Promise<number> {
    const buildings = await this.buildingRepo.findByPlayerId(playerId);
    const controlRoom = buildings.find(b => b.building_id === 'control_room');
    return controlRoom ? controlRoom.level : 0;
  }

  private getWarehouseBufferHours(level: number): number {
    const buildingConfig = this.configManager.getBuilding('warehouse');
    if (!buildingConfig) return 8;
    const levelConfig = buildingConfig.levels[String(level)];
    if (!levelConfig) return 8;
    return (levelConfig as Record<string, unknown>).afk_buffer_hours as number ?? 8;
  }
}
