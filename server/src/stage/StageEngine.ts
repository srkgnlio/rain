import type { ChallengeResult } from '@shared/types.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { CharacterRepository } from '../db/repositories/CharacterRepository.js';
import { ErosionManager } from '../erosion/ErosionManager.js';
import { InventoryService } from '../inventory/InventoryService.js';
import { CharacterManager } from '../character/CharacterManager.js';

/**
 * 推图引擎（StageEngine）
 * 负责关卡挑战、战斗检定和章节推进
 */
export class StageEngine {
  constructor(
    private playerRepo: PlayerRepository,
    private characterRepo: CharacterRepository,
    private configManager: ConfigManager,
    private erosionManager: ErosionManager,
    private inventoryService: InventoryService,
    private characterManager: CharacterManager,
  ) {}

  /**
   * 计算成功率（纯函数）
   * 公式: min(0.95, max(0, baseRate + (playerTotalStats - stageDifficulty) / 100))
   */
  static calculateSuccessRate(
    baseRate: number,
    playerTotalStats: number,
    stageDifficulty: number,
  ): number {
    return Math.min(0.95, Math.max(0, baseRate + (playerTotalStats - stageDifficulty) / 100));
  }

  /**
   * 挑战关卡
   * - 检查侵蚀档位是否允许战斗
   * - 计算成功率并随机判定
   * - 每次挑战增加1点侵蚀值
   * - 成功则推进关卡并发放奖励
   * - BOSS关卡通关解锁下一章节
   */
  async challenge(playerId: string, rng?: () => number): Promise<ChallengeResult> {
    const player = await this.playerRepo.findById(playerId);
    if (!player) {
      throw new Error(`Player not found: ${playerId}`);
    }

    // Check erosion allows fighting
    if (!ErosionManager.canFight(player.erosion, player.max_erosion)) {
      throw new Error('Erosion too high to fight. Current tier does not allow combat.');
    }

    // Get current chapter and stage config
    const chapterId = `chapter_${player.current_chapter}`;
    const chapterConfig = this.configManager.getChapter(chapterId);
    if (!chapterConfig) {
      throw new Error(`Chapter config not found: ${chapterId}`);
    }

    // Find the current stage config
    const stageKeys = Object.keys(chapterConfig.stages);
    const currentStageKey = this.findStageKey(stageKeys, player.current_stage);
    if (!currentStageKey) {
      throw new Error(`Stage config not found for stage ${player.current_stage} in ${chapterId}`);
    }

    const stageConfig = chapterConfig.stages[currentStageKey];

    // Calculate player total stats (sum of all character stats with erosion debuff)
    const characters = await this.characterRepo.findByPlayerId(playerId);
    let totalStats = 0;
    for (const char of characters) {
      const effectiveStats = this.characterManager.getEffectiveStats(
        char.character_template_id,
        char.level,
        player.erosion,
        player.max_erosion,
      );
      totalStats += effectiveStats.hp + effectiveStats.atk + effectiveStats.def;
    }

    // Calculate success rate
    const successRate = StageEngine.calculateSuccessRate(
      stageConfig.base_success_rate,
      totalStats,
      stageConfig.difficulty,
    );

    // Random determination
    const roll = rng ? rng() : Math.random();
    const success = roll < successRate;

    // Always add 1 erosion
    await this.erosionManager.addErosion(playerId, 1);

    const result: ChallengeResult = {
      success,
      erosionAdded: 1,
    };

    if (success) {
      // Determine if this is a BOSS stage (has unlocks_next_chapter)
      const isBoss = stageConfig.unlocks_next_chapter != null;

      if (isBoss) {
        // BOSS stage: unlock next chapter
        const nextChapterKey = stageConfig.unlocks_next_chapter!;
        // Extract chapter number from key like "chapter_2"
        const nextChapterNum = parseInt(nextChapterKey.replace('chapter_', ''), 10);

        // Update player: reset to stage 1 of next chapter, update highest_chapter
        const newHighest = Math.max(player.highest_chapter, nextChapterNum);
        await this.playerRepo.update(playerId, {
          current_chapter: nextChapterNum,
          current_stage: 1,
          highest_chapter: newHighest,
        });

        result.newChapter = nextChapterNum;
        result.newStage = 1;
      } else {
        // Normal stage: advance to next stage
        const newStage = player.current_stage + 1;
        await this.playerRepo.update(playerId, {
          current_stage: newStage,
        });

        result.newStage = newStage;
      }

      // Give rewards
      if (stageConfig.rewards) {
        result.rewards = {};
        for (const [rewardKey, amount] of Object.entries(stageConfig.rewards)) {
          if (amount <= 0) continue;
          if (rewardKey === 'ling_coins') {
            await this.playerRepo.updateResources(playerId, amount, 0);
          } else if (rewardKey === 'yi_gan') {
            await this.playerRepo.updateResources(playerId, 0, amount);
          } else {
            // Item reward
            await this.inventoryService.addItem(playerId, rewardKey, amount);
          }
          result.rewards[rewardKey] = amount;
        }
      }
    }

    return result;
  }

  /**
   * Find the stage key that matches the current stage number.
   * Stage keys can be like "1", "50", "100_boss", etc.
   * If no exact match, finds the closest stage key ≤ the current stage number.
   */
  private findStageKey(stageKeys: string[], stageNumber: number): string | undefined {
    // First try exact match
    const exact = stageKeys.find(k => k === String(stageNumber));
    if (exact) return exact;

    // Try keys that start with the stage number (e.g., "100_boss")
    const prefixed = stageKeys.find(k => k.startsWith(`${stageNumber}_`));
    if (prefixed) return prefixed;

    // Fall back to the closest stage key ≤ stageNumber
    const parsed = stageKeys.map(k => ({
      key: k,
      num: parseInt(k, 10),
    })).filter(p => !isNaN(p.num));

    parsed.sort((a, b) => b.num - a.num);
    const closest = parsed.find(p => p.num <= stageNumber);
    return closest?.key;
  }
}
