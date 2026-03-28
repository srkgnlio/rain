import { Router } from 'express';
import { z } from 'zod';
import { AuthService } from '../auth/AuthService.js';

const registerSchema = z.object({
  username: z.string().min(3).max(20),
  password: z.string().min(6),
});

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export function createAuthRoutes(authService: AuthService): Router {
  const router = Router();

  router.post('/register', async (req, res, next) => {
    try {
      const body = registerSchema.parse(req.body);
      const result = await authService.register(body.username, body.password);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const body = loginSchema.parse(req.body);
      const result = await authService.login(body.username, body.password);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
