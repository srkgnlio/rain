import type { CodexProgress, CodexEntry } from '@shared/types.js';
import { CodexRepository } from '../db/repositories/CodexRepository.js';
import { ConfigManager } from '../config/ConfigManager.js';

/**
 * 图鉴系统服务
 * 封装 CodexRepository，提供角色/诡异图鉴解锁和进度查询功能
 */
export class CodexService {
  constructor(
    private codexRepo: CodexRepository,
    private configManager: ConfigManager,
  ) {}

  /**
   * 解锁角色图鉴条目（幂等操作）
   */
  async unlockCharacter(playerId: string, characterId: string): Promise<void> {
    await this.codexRepo.unlock(playerId, 'character', characterId);
  }

  /**
   * 解锁诡异图鉴条目（幂等操作）
   */
  async unlockAnomaly(playerId: string, anomalyId: string): Promise<void> {
    await this.codexRepo.unlock(playerId, 'anomaly', anomalyId);
  }

  /**
   * 获取玩家图鉴进度
   * 返回角色图鉴和诡异图鉴的已解锁数/总数和条目列表
   */
  async getProgress(playerId: string): Promise<{ characters: CodexProgress; anomalies: CodexProgress }> {
    const characterRows = await this.codexRepo.getProgress(playerId, 'character');
    const anomalyRows = await this.codexRepo.getProgress(playerId, 'anomaly');

    const allCharacters = this.configManager.getAllCharacters();
    const totalCharacters = Object.keys(allCharacters).length;

    // For anomalies, there's no config file yet in MVP — use count of unlocked as denominator fallback
    // In a full implementation, this would come from a config file
    const totalAnomalies = anomalyRows.length;

    const characterEntries: CodexEntry[] = characterRows.map(row => ({
      entryType: 'character' as const,
      entryId: row.entry_id,
      unlockedAt: row.unlocked_at,
    }));

    const anomalyEntries: CodexEntry[] = anomalyRows.map(row => ({
      entryType: 'anomaly' as const,
      entryId: row.entry_id,
      unlockedAt: row.unlocked_at,
    }));

    return {
      characters: {
        unlocked: characterRows.length,
        total: totalCharacters,
        entries: characterEntries,
      },
      anomalies: {
        unlocked: anomalyRows.length,
        total: totalAnomalies,
        entries: anomalyEntries,
      },
    };
  }
}
