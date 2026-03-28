import { describe, it, expect, beforeEach, vi } from 'vitest';
import fc from 'fast-check';
import express from 'express';
import type { Express } from 'express';
import http from 'http';
import { createApiRouter, type ServiceDependencies } from './index.js';
import { errorHandler } from '../middleware/errorHandler.js';

// ─── Generators ───

/** Protected endpoints that require auth (method + path pairs) */
const protectedEndpoints: Array<{ method: string; path: string; body?: Record<string, unknown> }> = [
  { method: 'GET', path: '/api/player/profile' },
  { method: 'GET', path: '/api/player/characters' },
  { method: 'POST', path: '/api/idle/claim' },
  { method: 'POST', path: '/api/combat/stage' },
  { method: 'POST', path: '/api/gacha/pull', body: { poolId: 'standard' } },
  { method: 'GET', path: '/api/gacha/pools' },
  { method: 'POST', path: '/api/character/level_up', body: { characterId: 'c1' } },
  { method: 'POST', path: '/api/character/breakthrough', body: { characterId: 'c1' } },
  { method: 'POST', path: '/api/building/upgrade', body: { buildingId: 'warehouse' } },
  { method: 'GET', path: '/api/inventory' },
  { method: 'GET', path: '/api/codex' },
];

/** Arbitrary that picks a random protected endpoint */
const protectedEndpointArb = fc.constantFrom(...protectedEndpoints);

/** Endpoints that require a request body with Zod validation */
const validatedEndpoints: Array<{ method: string; path: string; requiredFields: string[] }> = [
  { method: 'POST', path: '/api/auth/register', requiredFields: ['username', 'password'] },
  { method: 'POST', path: '/api/auth/login', requiredFields: ['username', 'password'] },
  { method: 'POST', path: '/api/gacha/pull', requiredFields: ['poolId'] },
  { method: 'POST', path: '/api/character/level_up', requiredFields: ['characterId'] },
  { method: 'POST', path: '/api/character/breakthrough', requiredFields: ['characterId'] },
  { method: 'POST', path: '/api/building/upgrade', requiredFields: ['buildingId'] },
];

/** Arbitrary that picks a random validated endpoint */
const validatedEndpointArb = fc.constantFrom(...validatedEndpoints);

/** Generate an invalid auth token (random non-JWT string) */
const invalidTokenArb = fc.stringOf(
  fc.constantFrom(
    ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-'.split(''),
  ),
  { minLength: 1, maxLength: 50 },
);

/** Generate a random invalid body that is missing required fields */
function invalidBodyArb(requiredFields: string[]): fc.Arbitrary<Record<string, unknown>> {
  // Generate an object with random keys that do NOT include any required field
  return fc.dictionary(
    fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')), { minLength: 1, maxLength: 8 })
      .filter((key) => !requiredFields.includes(key)),
    fc.oneof(fc.integer(), fc.boolean(), fc.constant(null)),
    { minKeys: 0, maxKeys: 3 },
  );
}

// ─── Test helpers ───

function mockAuthService() {
  return {
    register: vi.fn().mockResolvedValue({ token: 'tok123', playerId: 'p1' }),
    login: vi.fn().mockResolvedValue({ token: 'tok456', playerId: 'p1' }),
    verifyToken: vi.fn().mockImplementation((token: string) => {
      if (token === 'valid-token') return { playerId: 'p1' };
      throw new Error('Invalid token');
    }),
  } as any;
}

function createMockDeps(): ServiceDependencies {
  return {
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
      findByPlayerId: vi.fn().mockReturnValue([]),
    } as any,
    idleEngine: {
      claimRewards: vi.fn().mockReturnValue({ lingCoins: 100, yiGan: 50, elapsedSeconds: 3600, cappedAtBuffer: false }),
    } as any,
    stageEngine: {
      challenge: vi.fn().mockResolvedValue({ success: true, newStage: 4, erosionAdded: 1 }),
    } as any,
    gachaService: {
      pull: vi.fn().mockResolvedValue({ characterId: 'char_001', rarity: 'SR', isNew: true }),
      getAvailablePools: vi.fn().mockResolvedValue([]),
    } as any,
    characterManager: {
      levelUp: vi.fn(),
      breakthrough: vi.fn().mockResolvedValue(undefined),
    } as any,
    baseManager: { upgradeBuilding: vi.fn() } as any,
    inventoryService: { getItems: vi.fn().mockReturnValue([]) } as any,
    codexService: {
      getProgress: vi.fn().mockReturnValue({
        characters: { unlocked: 0, total: 10, entries: [] },
        anomalies: { unlocked: 0, total: 0, entries: [] },
      }),
    } as any,
  };
}

function createTestApp(deps: ServiceDependencies): Express {
  const app = express();
  app.use(express.json());
  app.use('/api', createApiRouter(deps));
  app.use(errorHandler);
  return app;
}

function httpRequest(
  app: Express,
  method: string,
  path: string,
  opts?: { body?: unknown; authToken?: string | null },
): Promise<{ status: number; body: any }> {
  const server = http.createServer(app);

  return new Promise((resolve, reject) => {
    server.listen(0, () => {
      const addr = server.address() as { port: number };
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (opts?.authToken !== undefined && opts.authToken !== null) {
        headers['Authorization'] = `Bearer ${opts.authToken}`;
      }

      const req = http.request(
        {
          hostname: '127.0.0.1',
          port: addr.port,
          path,
          method: method.toUpperCase(),
          headers,
        },
        (res) => {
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
        },
      );

      req.on('error', (err: Error) => {
        server.close();
        reject(err);
      });

      if (opts?.body !== undefined) req.write(JSON.stringify(opts.body));
      req.end();
    });
  });
}

// ─── Property 26: API 认证与错误处理 ───
// Feature: rain-city-necropolis, Property 26: API 认证与错误处理
// **Validates: Requirements 11.6, 11.7, 11.8**

describe('Property 26: API 认证与错误处理', () => {
  let deps: ServiceDependencies;
  let app: Express;

  beforeEach(() => {
    deps = createMockDeps();
    app = createTestApp(deps);
  });

  // 26a: Any protected endpoint without auth token returns 401 with UNAUTHORIZED code
  it.each([{ numRuns: 100 }])(
    '26a: protected endpoints without auth return 401 UNAUTHORIZED',
    async () => {
      await fc.assert(
        fc.asyncProperty(protectedEndpointArb, async (endpoint) => {
          const res = await httpRequest(app, endpoint.method, endpoint.path, {
            body: endpoint.body,
            authToken: null,
          });

          expect(res.status).toBe(401);
          expect(res.body).toHaveProperty('error');
          expect(res.body.error).toHaveProperty('code', 'UNAUTHORIZED');
          expect(res.body.error).toHaveProperty('message');
        }),
        { numRuns: 100 },
      );
    },
  );

  // 26b: Protected endpoints with invalid tokens also return 401
  it.each([{ numRuns: 100 }])(
    '26b: protected endpoints with invalid auth tokens return 401 UNAUTHORIZED',
    async () => {
      await fc.assert(
        fc.asyncProperty(
          protectedEndpointArb,
          invalidTokenArb,
          async (endpoint, token) => {
            const res = await httpRequest(app, endpoint.method, endpoint.path, {
              body: endpoint.body,
              authToken: token,
            });

            expect(res.status).toBe(401);
            expect(res.body).toHaveProperty('error');
            expect(res.body.error).toHaveProperty('code', 'UNAUTHORIZED');
            expect(res.body.error).toHaveProperty('message');
          },
        ),
        { numRuns: 100 },
      );
    },
  );

  // 26c: Endpoints with invalid request bodies return 400 with VALIDATION_ERROR code
  it.each([{ numRuns: 100 }])(
    '26c: invalid request bodies return 400 VALIDATION_ERROR',
    async () => {
      await fc.assert(
        fc.asyncProperty(validatedEndpointArb, async (endpoint) => {
          const body = fc.sample(invalidBodyArb(endpoint.requiredFields), 1)[0];

          // For auth routes, no auth needed; for protected routes, use valid token
          const isAuthRoute = endpoint.path.startsWith('/api/auth/');
          const authToken = isAuthRoute ? null : 'valid-token';

          const res = await httpRequest(app, endpoint.method, endpoint.path, {
            body,
            authToken,
          });

          expect(res.status).toBe(400);
          expect(res.body).toHaveProperty('error');
          expect(res.body.error).toHaveProperty('code', 'VALIDATION_ERROR');
          expect(res.body.error).toHaveProperty('message');
        }),
        { numRuns: 100 },
      );
    },
  );

  // 26d: All error responses have the { error: { code, message } } structure
  it.each([{ numRuns: 100 }])(
    '26d: error responses always have { error: { code, message } } structure',
    async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom(
            // 401 scenarios: no auth on protected endpoints
            ...protectedEndpoints.map((ep) => ({
              ...ep,
              authToken: null as string | null,
              expectedStatus: 401,
            })),
            // 400 scenarios: invalid bodies on validated endpoints
            ...validatedEndpoints.map((ep) => ({
              method: ep.method,
              path: ep.path,
              body: {} as Record<string, unknown>,
              authToken: ep.path.startsWith('/api/auth/') ? null : ('valid-token' as string | null),
              expectedStatus: 400,
            })),
          ),
          async (scenario) => {
            const res = await httpRequest(app, scenario.method, scenario.path, {
              body: scenario.body,
              authToken: scenario.authToken,
            });

            expect(res.status).toBe(scenario.expectedStatus);
            // Verify error envelope structure
            expect(res.body).toHaveProperty('error');
            expect(typeof res.body.error).toBe('object');
            expect(res.body.error).toHaveProperty('code');
            expect(typeof res.body.error.code).toBe('string');
            expect(res.body.error).toHaveProperty('message');
            expect(typeof res.body.error.message).toBe('string');
          },
        ),
        { numRuns: 100 },
      );
    },
  );

  // 26e: 500 errors never expose internal details (message is always generic)
  it.each([{ numRuns: 100 }])(
    '26e: 500 errors never expose internal implementation details',
    async () => {
      // Make all service methods throw unexpected errors with internal details
      const internalErrorArb = fc.constantFrom(
        'SQLITE_ERROR: no such table: players',
        'Cannot read properties of undefined (reading "id")',
        'ECONNREFUSED 127.0.0.1:5432',
        'TypeError: db.prepare is not a function',
        'Error: JWT malformed at Object.module.exports',
        'stack trace: at AuthService.verifyToken (/app/src/auth.ts:42:11)',
      );

      // Endpoints that will trigger service calls (with valid auth)
      const serviceEndpoints = [
        { method: 'GET', path: '/api/player/profile' },
        { method: 'POST', path: '/api/idle/claim' },
        { method: 'POST', path: '/api/combat/stage' },
        { method: 'GET', path: '/api/inventory' },
        { method: 'GET', path: '/api/codex' },
      ];

      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom(...serviceEndpoints),
          internalErrorArb,
          async (endpoint, errorMsg) => {
            // Create fresh deps with services that throw internal errors
            const errorDeps = createMockDeps();
            (errorDeps.playerRepo.findById as any).mockImplementation(() => {
              throw new Error(errorMsg);
            });
            (errorDeps.idleEngine.claimRewards as any).mockImplementation(() => {
              throw new Error(errorMsg);
            });
            (errorDeps.stageEngine.challenge as any).mockImplementation(() => {
              throw new Error(errorMsg);
            });
            (errorDeps.inventoryService.getItems as any).mockImplementation(() => {
              throw new Error(errorMsg);
            });
            (errorDeps.codexService.getProgress as any).mockImplementation(() => {
              throw new Error(errorMsg);
            });

            const errorApp = createTestApp(errorDeps);

            const res = await httpRequest(errorApp, endpoint.method, endpoint.path, {
              authToken: 'valid-token',
            });

            // Some error messages match patterns in errorHandler (e.g. "not found")
            // that produce 400 instead of 500. We verify the structure regardless.
            expect(res.body).toHaveProperty('error');
            expect(res.body.error).toHaveProperty('code');
            expect(res.body.error).toHaveProperty('message');

            // For 500 responses specifically, verify no internal details leak
            if (res.status === 500) {
              expect(res.body.error.code).toBe('INTERNAL_ERROR');
              expect(res.body.error.message).toBe('An internal error occurred');
              // Ensure the internal error message is NOT in the response
              const responseStr = JSON.stringify(res.body);
              expect(responseStr).not.toContain('SQLITE');
              expect(responseStr).not.toContain('ECONNREFUSED');
              expect(responseStr).not.toContain('stack trace');
              expect(responseStr).not.toContain('.ts:');
              expect(responseStr).not.toContain('TypeError');
              expect(responseStr).not.toContain('JWT malformed');
            }
          },
        ),
        { numRuns: 100 },
      );
    },
  );
});
