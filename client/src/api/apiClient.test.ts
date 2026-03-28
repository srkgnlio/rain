import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import type { AxiosInstance, InternalAxiosRequestConfig, AxiosResponse, AxiosError } from 'axios';

// We need to test the interceptor logic in isolation.
// Capture interceptors registered during module import.
let requestInterceptorFulfilled: (config: InternalAxiosRequestConfig) => InternalAxiosRequestConfig;
let responseInterceptorFulfilled: (response: AxiosResponse) => AxiosResponse;
let responseInterceptorRejected: (error: AxiosError) => Promise<never>;

const mockAxiosInstance = {
  interceptors: {
    request: {
      use: vi.fn((fulfilled: any) => {
        requestInterceptorFulfilled = fulfilled;
      }),
    },
    response: {
      use: vi.fn((fulfilled: any, rejected: any) => {
        responseInterceptorFulfilled = fulfilled;
        responseInterceptorRejected = rejected;
      }),
    },
  },
  get: vi.fn(),
  post: vi.fn(),
  defaults: { headers: { common: {} } },
} as unknown as AxiosInstance;

vi.mock('axios', () => ({
  default: {
    create: vi.fn(() => mockAxiosInstance),
  },
}));

// Must import after mock setup
const { api, TOKEN_KEY } = await import('./apiClient');

describe('apiClient', () => {
  beforeEach(() => {
    vi.spyOn(Storage.prototype, 'getItem');
    vi.spyOn(Storage.prototype, 'setItem');
    vi.spyOn(Storage.prototype, 'removeItem');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  describe('axios instance creation', () => {
    it('creates axios instance with correct config', () => {
      expect(axios.create).toHaveBeenCalledWith(
        expect.objectContaining({
          baseURL: expect.any(String),
          timeout: 5000,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });
  });

  describe('request interceptor', () => {
    it('attaches Bearer token when token exists in localStorage', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockReturnValue('test-token-123');
      const config = { headers: {} } as InternalAxiosRequestConfig;
      const result = requestInterceptorFulfilled(config);
      expect(result.headers.Authorization).toBe('Bearer test-token-123');
    });

    it('does not attach Authorization header when no token', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockReturnValue(null);
      const config = { headers: {} } as InternalAxiosRequestConfig;
      const result = requestInterceptorFulfilled(config);
      expect(result.headers.Authorization).toBeUndefined();
    });
  });

  describe('response interceptor', () => {
    it('passes through successful responses', () => {
      const response = { data: { ok: true }, status: 200 } as AxiosResponse;
      expect(responseInterceptorFulfilled(response)).toBe(response);
    });

    it('handles 401 by clearing token and redirecting', async () => {
      localStorage.setItem(TOKEN_KEY, 'old-token');
      const originalHref = window.location.href;
      // Mock window.location
      Object.defineProperty(window, 'location', {
        value: { href: originalHref },
        writable: true,
      });

      const error = {
        response: {
          status: 401,
          data: { error: { message: 'Token expired' } },
        },
      } as AxiosError;

      await expect(responseInterceptorRejected(error)).rejects.toThrow('Token expired');
      expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
      expect(window.location.href).toBe('/login');
    });

    it('handles 400 by extracting error message', async () => {
      const error = {
        response: {
          status: 400,
          data: { error: { message: '资源不足' } },
        },
      } as AxiosError;

      await expect(responseInterceptorRejected(error)).rejects.toThrow('资源不足');
    });

    it('handles 500 with generic message', async () => {
      const error = {
        response: {
          status: 500,
          data: { error: { message: 'Internal details' } },
        },
      } as AxiosError;

      await expect(responseInterceptorRejected(error)).rejects.toThrow('服务器繁忙，请稍后重试');
    });

    it('handles network errors (no response)', async () => {
      const error = {
        response: undefined,
        code: undefined,
      } as unknown as AxiosError;

      await expect(responseInterceptorRejected(error)).rejects.toThrow('网络连接错误，请检查网络');
    });

    it('handles timeout errors', async () => {
      const error = {
        code: 'ECONNABORTED',
        response: undefined,
      } as unknown as AxiosError;

      await expect(responseInterceptorRejected(error)).rejects.toThrow('请求超时，请稍后重试');
    });
  });

  describe('api methods', () => {
    it('auth.register calls POST /auth/register', async () => {
      (mockAxiosInstance.post as any).mockResolvedValue({
        data: { token: 'tok', playerId: 'p1' },
      });
      const result = await api.auth.register('user1', 'pass123');
      expect(mockAxiosInstance.post).toHaveBeenCalledWith('/auth/register', {
        username: 'user1',
        password: 'pass123',
      });
      expect(result).toEqual({ token: 'tok', playerId: 'p1' });
    });

    it('auth.login calls POST /auth/login', async () => {
      (mockAxiosInstance.post as any).mockResolvedValue({
        data: { token: 'tok', playerId: 'p1' },
      });
      const result = await api.auth.login('user1', 'pass123');
      expect(mockAxiosInstance.post).toHaveBeenCalledWith('/auth/login', {
        username: 'user1',
        password: 'pass123',
      });
      expect(result).toEqual({ token: 'tok', playerId: 'p1' });
    });

    it('player.getProfile calls GET /player/profile', async () => {
      const profile = { id: 'p1', erosion: 10, maxErosion: 100 };
      (mockAxiosInstance.get as any).mockResolvedValue({ data: profile });
      const result = await api.player.getProfile();
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/player/profile');
      expect(result).toEqual(profile);
    });

    it('player.getCharacters calls GET /player/characters', async () => {
      const chars = [{ id: 'c1' }];
      (mockAxiosInstance.get as any).mockResolvedValue({ data: { characters: chars } });
      const result = await api.player.getCharacters();
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/player/characters');
      expect(result).toEqual(chars);
    });

    it('idle.claimRewards calls POST /idle/claim', async () => {
      const idleResult = { lingCoins: 100, yiGan: 50, elapsedSeconds: 3600, cappedAtBuffer: false };
      (mockAxiosInstance.post as any).mockResolvedValue({ data: idleResult });
      const result = await api.idle.claimRewards();
      expect(mockAxiosInstance.post).toHaveBeenCalledWith('/idle/claim');
      expect(result).toEqual(idleResult);
    });

    it('combat.challengeStage calls POST /combat/stage', async () => {
      const combatResult = { success: true, erosionAdded: 1 };
      (mockAxiosInstance.post as any).mockResolvedValue({ data: combatResult });
      const result = await api.combat.challengeStage();
      expect(mockAxiosInstance.post).toHaveBeenCalledWith('/combat/stage');
      expect(result).toEqual(combatResult);
    });

    it('gacha.pull calls POST /gacha/pull with poolId', async () => {
      const pullResult = { characterId: 'c1', rarity: 'SR', isNew: true };
      (mockAxiosInstance.post as any).mockResolvedValue({ data: pullResult });
      const result = await api.gacha.pull('standard');
      expect(mockAxiosInstance.post).toHaveBeenCalledWith('/gacha/pull', { poolId: 'standard' });
      expect(result).toEqual(pullResult);
    });

    it('gacha.getPools calls GET /gacha/pools', async () => {
      const pools = [{ poolId: 'standard', name: '标准池' }];
      (mockAxiosInstance.get as any).mockResolvedValue({ data: { pools } });
      const result = await api.gacha.getPools();
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/gacha/pools');
      expect(result).toEqual(pools);
    });

    it('character.levelUp calls POST /character/level_up', async () => {
      (mockAxiosInstance.post as any).mockResolvedValue({ data: { success: true } });
      const result = await api.character.levelUp('char1');
      expect(mockAxiosInstance.post).toHaveBeenCalledWith('/character/level_up', { characterId: 'char1' });
      expect(result).toEqual({ success: true });
    });

    it('character.breakthrough calls POST /character/breakthrough', async () => {
      (mockAxiosInstance.post as any).mockResolvedValue({ data: { success: true } });
      const result = await api.character.breakthrough('char1');
      expect(mockAxiosInstance.post).toHaveBeenCalledWith('/character/breakthrough', { characterId: 'char1' });
      expect(result).toEqual({ success: true });
    });

    it('building.upgrade calls POST /building/upgrade', async () => {
      (mockAxiosInstance.post as any).mockResolvedValue({ data: { success: true } });
      const result = await api.building.upgrade('control_room');
      expect(mockAxiosInstance.post).toHaveBeenCalledWith('/building/upgrade', { buildingId: 'control_room' });
      expect(result).toEqual({ success: true });
    });

    it('inventory.getItems calls GET /inventory', async () => {
      const items = [{ itemTemplateId: 'item1', quantity: 5 }];
      (mockAxiosInstance.get as any).mockResolvedValue({ data: { items } });
      const result = await api.inventory.getItems();
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/inventory');
      expect(result).toEqual(items);
    });

    it('codex.getProgress calls GET /codex', async () => {
      const progress = { characters: { unlocked: 3, total: 10 }, anomalies: { unlocked: 1, total: 5 } };
      (mockAxiosInstance.get as any).mockResolvedValue({ data: progress });
      const result = await api.codex.getProgress();
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/codex');
      expect(result).toEqual(progress);
    });
  });
});
