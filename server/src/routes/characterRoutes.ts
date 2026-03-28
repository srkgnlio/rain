import { Router } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../auth/authMiddleware.js';
import { CharacterManager } from '../character/CharacterManager.js';

const characterIdSchema = z.object({
  characterId: z.string().min(1),
});

export function createCharacterRoutes(characterManager: CharacterManager): Router {
  const router = Router();

  router.post('/level_up', async (req, res, next) => {
    try {
      const { playerId } = req as AuthenticatedRequest;
      const body = characterIdSchema.parse(req.body);
      await characterManager.levelUp(playerId, body.characterId);
      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/breakthrough', async (req, res, next) => {
    try {
      const { playerId } = req as AuthenticatedRequest;
      const body = characterIdSchema.parse(req.body);
      await characterManager.breakthrough(playerId, body.characterId);
      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
