import { Router } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../auth/authMiddleware.js';
import { GachaService } from '../gacha/GachaService.js';

const pullSchema = z.object({
  poolId: z.string().min(1),
});

export function createGachaRoutes(gachaService: GachaService): Router {
  const router = Router();

  router.post('/pull', async (req, res, next) => {
    try {
      const { playerId } = req as AuthenticatedRequest;
      const body = pullSchema.parse(req.body);
      const result = await gachaService.pull(playerId, body.poolId);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/pools', async (_req, res, next) => {
    try {
      const pools = await gachaService.getAvailablePools();
      res.json({ pools });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
