import { describe, it, expect, beforeEach, vi } from 'vitest';
import express from 'express';
import type { Express } from 'express';
import { createApiRouter, type ServiceDependencies } from './index.js';
import { errorHandler } from '../middleware/errorHandler.js';

// Minimal mock helpers
function mockAuthService() {
  return {
    register: vi.fn().mockResolvedValue({ token: 'tok123', playerId: 'p1' }),
    login: vi.fn().mockResolvedValue({ token: 'tok456', playerId: 'p1' }),
    verifyToken: vi.fn().mockReturnValue({ playerId: 'p1' }),
  } as any;
}

function createTestApp(deps: ServiceDependencies): Express {
  const app = express();
  app.use(express.json());
  app.use('/api', createApiRouter(deps));
  app.use(errorHandler);
  return app;
}

async function request(app: Express, method: string, path: string, body?: unknown) {
  // Use a simple http approach via the app's handle
  const { default: http } = await import('http');
  const server = http.createServer(app);

  return new Promise<{ status: number; body: any }>((resolve, reject) => {
    server.listen(0, () => {
      const addr = server.address() as { port: number };
      const options: any = {
        hostname: '127.0.0.1',
        port: addr.port,
        path,
        method: method.toUpperCase(),
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer valid-token',
        },
      };

      const req = http.request(options, (res) => {
        let data = '';
        res.on('data', (chunk: string) => (data += chunk));
        res.on('end', () => {
          server.close();
          try {
            resolve({ status: res.statusCode!, body: JSON.parse(data) });
          } catch {
            resolve({ status: res.statusCode!, body: data });
          }
        });
      });

      req.on('error', (err: Error) => {
        server.close();
        reject(err);
      });

      if (body) req.write(JSON.stringify(body));
      req.end();
    });
  });
}

async function requestNoAuth(app: Express, method: string, path: string, body?: unknown) {
  const { default: http } = await import('http');
  const server = http.createServer(app);

  return new Promise<{ status: number; body: any }>((resolve, reject) => {
    server.listen(0, () => {
      const addr = server.address() as { port: number };
      const options: any = {
        hostname: '127.0.0.1',
        port: addr.port,
        path,
        method: method.toUpperCase(),
        headers: { 'Content-Type': 'application/json' },
      };

      const req = http.request(options, (res) => {
        let data = '';
        res.on('data', (chunk: string) => (data += chunk));
        res.on('end', () => {
          server.close();
          try {
            resolve({ status: res.statusCode!, body: JSON.parse(data) });
          } catch {
            resolve({ status: res.statusCode!, body: data });
          }
        });
      });

      req.on('error', (err: Error) => {
        server.close();
        reject(err);
      });

      if (body) req.write(JSON.stringify(body));
      req.end();
    });
  });
}

describe('API Routes', () => {
  let deps: ServiceDependencies;
  let app: Express;

  beforeEach(() => {
    deps = {
      authService: mockAuthService(),
      playerRepo: {
        findById: vi.fn().mockReturnValue({
          id: 'p1', erosion: 10, max_erosion: 100,
          ling_coins: 500, yi_gan: 200,
          current_chapter: 1, current_stage: 3,
          highest_chapter: 1, last_claim_ts: 1000,
        }),
      } as any,
      characterRepo: {
        findByPlayerId: vi.fn().mockReturnValue([{
          id: 'c1', player_id: 'p1', character_template_id: 'char_001',
          level: 5, breakthrough_stage: 'fanqu', is_first_breakthrough: 0, created_at: 100,
        }]),
      } as any,
      idleEngine: { claimRewards: vi.fn().mockReturnValue({ lingCoins: 100, yiGan: 50, elapsedSeconds: 3600, cappedAtBuffer: false }) } as any,
      stageEngine: { challenge: vi.fn().mockResolvedValue({ success: true, newStage: 4, erosionAdded: 1 }) } as any,
      gachaService: {
        pull: vi.fn().mockResolvedValue({ characterId: 'char_001', rarity: 'SR', isNew: true }),
        getAvailablePools: vi.fn().mockResolvedValue([{ poolId: 'standard', name: 'Standard', type: 'standard', costItem: 'gacha_ticket', costAmount: 1 }]),
      } as any,
      characterManager: {
        levelUp: vi.fn(),
        breakthrough: vi.fn().mockResolvedValue(undefined),
      } as any,
      baseManager: { upgradeBuilding: vi.fn() } as any,
      inventoryService: { getItems: vi.fn().mockReturnValue([{ itemTemplateId: 'item_001', quantity: 5 }]) } as any,
      codexService: {
        getProgress: vi.fn().mockReturnValue({
          characters: { unlocked: 1, total: 10, entries: [] },
          anomalies: { unlocked: 0, total: 0, entries: [] },
        }),
      } as any,
    };
    app = createTestApp(deps);
  });

  describe('Auth routes (no auth required)', () => {
    it('POST /api/auth/register', async () => {
      const res = await requestNoAuth(app, 'POST', '/api/auth/register', { username: 'testuser', password: 'pass123' });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ token: 'tok123', playerId: 'p1' });
    });

    it('POST /api/auth/login', async () => {
      const res = await requestNoAuth(app, 'POST', '/api/auth/login', { username: 'testuser', password: 'pass123' });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ token: 'tok456', playerId: 'p1' });
    });

    it('POST /api/auth/register with invalid body returns 400', async () => {
      const res = await requestNoAuth(app, 'POST', '/api/auth/register', { username: 'ab' });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Protected routes require auth', () => {
    it('GET /api/player/profile without auth returns 401', async () => {
      const res = await requestNoAuth(app, 'GET', '/api/player/profile');
      expect(res.status).toBe(401);
    });

    it('GET /api/player/profile with auth returns player data', async () => {
      const res = await request(app, 'GET', '/api/player/profile');
      expect(res.status).toBe(200);
      expect(res.body.id).toBe('p1');
      expect(res.body.erosion).toBe(10);
    });

    it('GET /api/player/characters', async () => {
      const res = await request(app, 'GET', '/api/player/characters');
      expect(res.status).toBe(200);
      expect(res.body.characters).toHaveLength(1);
      expect(res.body.characters[0].characterTemplateId).toBe('char_001');
    });
  });

  describe('Idle routes', () => {
    it('POST /api/idle/claim', async () => {
      const res = await request(app, 'POST', '/api/idle/claim');
      expect(res.status).toBe(200);
      expect(res.body.lingCoins).toBe(100);
    });
  });

  describe('Combat routes', () => {
    it('POST /api/combat/stage', async () => {
      const res = await request(app, 'POST', '/api/combat/stage');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe('Gacha routes', () => {
    it('POST /api/gacha/pull', async () => {
      const res = await request(app, 'POST', '/api/gacha/pull', { poolId: 'standard' });
      expect(res.status).toBe(200);
      expect(res.body.characterId).toBe('char_001');
    });

    it('POST /api/gacha/pull with missing poolId returns 400', async () => {
      const res = await request(app, 'POST', '/api/gacha/pull', {});
      expect(res.status).toBe(400);
    });

    it('GET /api/gacha/pools', async () => {
      const res = await request(app, 'GET', '/api/gacha/pools');
      expect(res.status).toBe(200);
      expect(res.body.pools).toHaveLength(1);
    });
  });

  describe('Character routes', () => {
    it('POST /api/character/level_up', async () => {
      const res = await request(app, 'POST', '/api/character/level_up', { characterId: 'c1' });
      expect(res.status).toBe(200);
      expect(deps.characterManager.levelUp).toHaveBeenCalledWith('p1', 'c1');
    });

    it('POST /api/character/breakthrough', async () => {
      const res = await request(app, 'POST', '/api/character/breakthrough', { characterId: 'c1' });
      expect(res.status).toBe(200);
      expect(deps.characterManager.breakthrough).toHaveBeenCalledWith('p1', 'c1');
    });

    it('POST /api/character/level_up with missing characterId returns 400', async () => {
      const res = await request(app, 'POST', '/api/character/level_up', {});
      expect(res.status).toBe(400);
    });
  });

  describe('Building routes', () => {
    it('POST /api/building/upgrade', async () => {
      const res = await request(app, 'POST', '/api/building/upgrade', { buildingId: 'warehouse' });
      expect(res.status).toBe(200);
      expect(deps.baseManager.upgradeBuilding).toHaveBeenCalledWith('p1', 'warehouse');
    });

    it('POST /api/building/upgrade with missing buildingId returns 400', async () => {
      const res = await request(app, 'POST', '/api/building/upgrade', {});
      expect(res.status).toBe(400);
    });
  });

  describe('Inventory routes', () => {
    it('GET /api/inventory', async () => {
      const res = await request(app, 'GET', '/api/inventory');
      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(1);
    });
  });

  describe('Codex routes', () => {
    it('GET /api/codex', async () => {
      const res = await request(app, 'GET', '/api/codex');
      expect(res.status).toBe(200);
      expect(res.body.characters.unlocked).toBe(1);
    });
  });
});
