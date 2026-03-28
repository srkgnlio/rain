import type { ErosionTier } from '@shared/types.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';

/**
 * 侵蚀值管理器
 * 纯函数（static）用于档位判定和减益计算
 * 实例方法用于数据库操作
 */
export class ErosionManager {
  constructor(
    private playerRepo: PlayerRepository,
    private configManager: ConfigManager,
  ) {}

  // ─── Pure Functions (static) ───

  /**
   * 根据侵蚀百分比返回档位
   * 0-49% = safe, 50-69% = danger, 70-89% = entangled, 90-100% = soul_shatter
   */
  static getTier(currentErosion: number, maxErosion: number): ErosionTier {
    if (maxErosion <= 0) return 'soul_shatter';
    const percent = (currentErosion / maxErosion) * 100;
    if (percent >= 90) return 'soul_shatter';
    if (percent >= 70) return 'entangled';
    if (percent >= 50) return 'danger';
    return 'safe';
  }

  /**
   * 根据档位返回减益系数
   * safe=1.0, danger=0.9, entangled=线性插值(0.75→0.01), soul_shatter=0.5
   */
  static getDebuffMultiplier(currentErosion: number, maxErosion: number): number {
    const tier = ErosionManager.getTier(currentErosion, maxErosion);
    switch (tier) {
      case 'safe':
        return 1.0;
      case 'danger':
        return 0.9;
      case 'entangled': {
        if (maxErosion <= 0) return 0.75;
        const percent = (currentErosion / maxErosion) * 100;
        // Linear interpolation: at 70% → 0.75, at 89% → 0.01
        const maxMult = 0.75;
        const minMult = 0.01;
        const multiplier = maxMult - (maxMult - minMult) * (percent - 70) / 19;
        return Math.max(minMult, Math.min(maxMult, multiplier));
      }
      case 'soul_shatter':
        return 0.5;
    }
  }

  /**
   * 是否可以战斗 — false for entangled and soul_shatter
   */
  static canFight(currentErosion: number, maxErosion: number): boolean {
    const tier = ErosionManager.getTier(currentErosion, maxErosion);
    return tier === 'safe' || tier === 'danger';
  }

  /**
   * 是否可以推图 — false for entangled and soul_shatter
   */
  static canProceed(currentErosion: number, maxErosion: number): boolean {
    const tier = ErosionManager.getTier(currentErosion, maxErosion);
    return tier === 'safe' || tier === 'danger';
  }

  /**
   * 是否暂停挂机 — true only for soul_shatter
   */
  static isAfkPaused(currentErosion: number, maxErosion: number): boolean {
    return ErosionManager.getTier(currentErosion, maxErosion) === 'soul_shatter';
  }

  // ─── Database Methods (instance) ───

  /**
   * 增加侵蚀值，上限为 maxErosion
   */
  async addErosion(playerId: string, amount: number): Promise<void> {
    const player = await this.playerRepo.findById(playerId);
    if (!player) throw new Error(`Player not found: ${playerId}`);

    const newErosion = Math.min(player.erosion + amount, player.max_erosion);
    await this.playerRepo.update(playerId, { erosion: newErosion });
  }

  /**
   * 回复（降低）侵蚀值，基于时间和主控室等级
   * minutes: 经过的分钟数
   * controlRoomLevel: 主控室等级
   */
  async recoverErosion(playerId: string, minutes: number, controlRoomLevel: number): Promise<void> {
    const player = await this.playerRepo.findById(playerId);
    if (!player) throw new Error(`Player not found: ${playerId}`);

    const recoveryConfig = this.configManager.getErosionRecovery();
    const baseRate = recoveryConfig.base_recovery_per_min;

    // Get control room bonus from building config
    let recoveryRate = baseRate;
    const buildingConfig = this.configManager.getBuilding('control_room');
    if (buildingConfig) {
      const levelConfig = buildingConfig.levels[String(controlRoomLevel)];
      if (levelConfig && 'erosion_recovery_per_min' in levelConfig) {
        recoveryRate = (levelConfig as any).erosion_recovery_per_min;
      }
    }

    const totalRecovery = Math.floor(recoveryRate * minutes);
    const newErosion = Math.max(0, player.erosion - totalRecovery);
    await this.playerRepo.update(playerId, { erosion: newErosion });
  }

  /**
   * 永久提升侵蚀上限
   */
  async increaseMaxErosion(playerId: string, amount: number): Promise<void> {
    const player = await this.playerRepo.findById(playerId);
    if (!player) throw new Error(`Player not found: ${playerId}`);

    const newMax = player.max_erosion + amount;
    await this.playerRepo.update(playerId, { max_erosion: newMax });
  }
}
