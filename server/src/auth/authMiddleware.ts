import type { Request, Response, NextFunction } from 'express';
import { AuthService } from './AuthService.js';

export interface AuthenticatedRequest extends Request {
  playerId: string;
}

export function authMiddleware(authService: AuthService) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Missing or invalid authorization header' } });
      return;
    }

    const token = authHeader.slice(7);

    try {
      const { playerId } = authService.verifyToken(token);
      (req as AuthenticatedRequest).playerId = playerId;
      next();
    } catch {
      res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } });
    }
  };
}
