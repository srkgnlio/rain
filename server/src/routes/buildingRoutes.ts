import { Router } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from '../auth/authMiddleware.js';
import { BaseManager } from '../base/BaseManager.js';

const upgradeSchema = z.object({
  buildingId: z.string().min(1),
});

export function createBuildingRoutes(baseManager: BaseManager): Router {
  const router = Router();

  router.post('/upgrade', async (req, res, next) => {
    try {
      const { playerId } = req as AuthenticatedRequest;
      const body = upgradeSchema.parse(req.body);
      await baseManager.upgradeBuilding(playerId, body.buildingId);
      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
