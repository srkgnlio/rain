import { Router } from 'express';
import type { AuthenticatedRequest } from '../auth/authMiddleware.js';
import { StageEngine } from '../stage/StageEngine.js';

export function createCombatRoutes(stageEngine: StageEngine): Router {
  const router = Router();

  router.post('/stage', async (req, res, next) => {
    try {
      const { playerId } = req as AuthenticatedRequest;
      const result = await stageEngine.challenge(playerId);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
