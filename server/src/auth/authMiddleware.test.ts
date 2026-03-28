import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import express from 'express';
import http from 'http';
import { AuthService } from './AuthService.js';
import { authMiddleware, type AuthenticatedRequest } from './authMiddleware.js';
import { initializeDatabase } from '../db/database.js';
import { ConfigManager } from '../config/ConfigManager.js';

describe('authMiddleware', () => {
  let db: Database.Database;
  let authService: AuthService;
  let app: express.Express;
  let server: http.Server;
  let baseUrl: string;

  beforeEach(async () => {
    db = new Database(':memory:');
    initializeDatabase(db);
    ConfigManager.getInstance().load();
    authService = new AuthService(db);

    app = express();
    app.use(express.json());

    // Protected test route
    app.get('/protected', authMiddleware(authService), (req, res) => {
      const authReq = req as AuthenticatedRequest;
      res.json({ playerId: authReq.playerId });
    });

    server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(() => {
    server?.close();
    db?.close();
  });

  it('should return 401 when no Authorization header is provided', async () => {
    const res = await fetch(`${baseUrl}/protected`);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('should return 401 when Authorization header has no Bearer prefix', async () => {
    const res = await fetch(`${baseUrl}/protected`, {
      headers: { Authorization: 'Basic abc123' },
    });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('should return 401 when token is invalid', async () => {
    const res = await fetch(`${baseUrl}/protected`, {
      headers: { Authorization: 'Bearer invalid-token' },
    });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe('UNAUTHORIZED');
  });

  it('should pass through and inject playerId for valid token', async () => {
    const { token, playerId } = await authService.register('testuser', 'password123');

    const res = await fetch(`${baseUrl}/protected`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.playerId).toBe(playerId);
  });

  it('should return 401 when Bearer token is empty', async () => {
    const res = await fetch(`${baseUrl}/protected`, {
      headers: { Authorization: 'Bearer ' },
    });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe('UNAUTHORIZED');
  });
});
