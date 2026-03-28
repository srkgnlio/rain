import { Router } from 'express';
import type { AuthenticatedRequest } from '../auth/authMiddleware.js';
import { IdleEngine } from '../idle/IdleEngine.js';

export function createIdleRoutes(idleEngine: IdleEngine): Router {
  const router = Router();

  router.post('/claim', async (req, res, next) => {
    try {
      const { playerId } = req as AuthenticatedRequest;
      const result = await idleEngine.claimRewards(playerId);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
