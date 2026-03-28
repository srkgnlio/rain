import { Router } from 'express';
import type { AuthenticatedRequest } from '../auth/authMiddleware.js';
import { InventoryService } from '../inventory/InventoryService.js';

export function createInventoryRoutes(inventoryService: InventoryService): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const { playerId } = req as AuthenticatedRequest;
      const items = await inventoryService.getItems(playerId);
      res.json({ items });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
