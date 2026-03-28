import { Router } from 'express';
import type { AuthenticatedRequest } from '../auth/authMiddleware.js';
import { CodexService } from '../codex/CodexService.js';

export function createCodexRoutes(codexService: CodexService): Router {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const { playerId } = req as AuthenticatedRequest;
      const progress = await codexService.getProgress(playerId);
      res.json(progress);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
