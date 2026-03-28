import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  // Zod validation errors → 400
  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request parameters',
        details,
      },
    });
    return;
  }

  if (err instanceof Error) {
    const msg = err.message;

    // Username conflict → 409
    if (msg.includes('already taken') || msg.includes('Username already')) {
      res.status(409).json({
        error: { code: 'CONFLICT', message: msg },
      });
      return;
    }

    // Forbidden (erosion too high) → 403
    if (msg.includes('Erosion too high')) {
      res.status(403).json({
        error: { code: 'FORBIDDEN', message: msg },
      });
      return;
    }

    // Bad request (insufficient resources, not found, ownership) → 400
    if (
      msg.includes('Insufficient') ||
      msg.includes('not found') ||
      msg.includes('does not belong')
    ) {
      res.status(400).json({
        error: { code: 'BAD_REQUEST', message: msg },
      });
      return;
    }
  }

  // Default: internal error → 500
  console.error('Internal server error:', err);
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An internal error occurred',
    },
  });
}
