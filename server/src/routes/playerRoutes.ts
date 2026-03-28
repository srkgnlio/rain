import { Router } from 'express';
import type { AuthenticatedRequest } from '../auth/authMiddleware.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { CharacterRepository } from '../db/repositories/CharacterRepository.js';

export function createPlayerRoutes(
  playerRepo: PlayerRepository,
  characterRepo: CharacterRepository,
): Router {
  const router = Router();

  router.get('/profile', async (req, res, next) => {
    try {
      const { playerId } = req as AuthenticatedRequest;
      const player = await playerRepo.findById(playerId);
      if (!player) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Player not found' } });
        return;
      }
      res.json({
        id: player.id,
        erosion: player.erosion,
        maxErosion: player.max_erosion,
        lingCoins: player.ling_coins,
        yiGan: player.yi_gan,
        currentChapter: player.current_chapter,
        currentStage: player.current_stage,
        highestChapter: player.highest_chapter,
        lastClaimTs: player.last_claim_ts,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/characters', async (req, res, next) => {
    try {
      const { playerId } = req as AuthenticatedRequest;
      const rows = await characterRepo.findByPlayerId(playerId);
      const characters = rows.map((r) => ({
        id: r.id,
        playerId: r.player_id,
        characterTemplateId: r.character_template_id,
        level: r.level,
        breakthroughStage: r.breakthrough_stage,
        isFirstBreakthrough: r.is_first_breakthrough === 1,
      }));
      res.json({ characters });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
