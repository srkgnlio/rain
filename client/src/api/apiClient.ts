import axios from 'axios';
import type {
  AuthResponse,
  PlayerData,
  PlayerCharacter,
  IdleResult,
  ChallengeResult,
  PullResult,
  PoolInfo,
  InventoryItem,
  CodexProgress,
} from '@shared/types';

const TOKEN_KEY = 'rain_city_token';

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 5000,
  headers: { 'Content-Type': 'application/json' },
});

// Request interceptor: attach Bearer token
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor: unified error handling
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.code === 'ECONNABORTED') {
      return Promise.reject(new Error('请求超时，请稍后重试'));
    }

    if (!error.response) {
      return Promise.reject(new Error('网络连接错误，请检查网络'));
    }

    const { status, data } = error.response;

    if (status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      window.location.href = '/login';
      return Promise.reject(new Error(data?.error?.message || '认证失败，请重新登录'));
    }

    if (status === 400) {
      const message = data?.error?.message || '请求参数错误';
      return Promise.reject(new Error(message));
    }

    if (status >= 500) {
      return Promise.reject(new Error('服务器繁忙，请稍后重试'));
    }

    return Promise.reject(new Error(data?.error?.message || '未知错误'));
  },
);


// ============================================================
// API Methods
// ============================================================

export const api = {
  auth: {
    register: (username: string, password: string) =>
      apiClient.post<AuthResponse>('/auth/register', { username, password }).then((r) => r.data),
    login: (username: string, password: string) =>
      apiClient.post<AuthResponse>('/auth/login', { username, password }).then((r) => r.data),
  },

  player: {
    getProfile: () =>
      apiClient.get<PlayerData>('/player/profile').then((r) => r.data),
    getCharacters: () =>
      apiClient.get<{ characters: PlayerCharacter[] }>('/player/characters').then((r) => r.data.characters),
  },

  idle: {
    claimRewards: () =>
      apiClient.post<IdleResult>('/idle/claim').then((r) => r.data),
  },

  combat: {
    challengeStage: () =>
      apiClient.post<ChallengeResult>('/combat/stage').then((r) => r.data),
  },

  gacha: {
    pull: (poolId: string) =>
      apiClient.post<PullResult>('/gacha/pull', { poolId }).then((r) => r.data),
    getPools: () =>
      apiClient.get<{ pools: PoolInfo[] }>('/gacha/pools').then((r) => r.data.pools),
  },

  character: {
    levelUp: (characterId: string) =>
      apiClient.post<{ success: boolean }>('/character/level_up', { characterId }).then((r) => r.data),
    breakthrough: (characterId: string) =>
      apiClient.post<{ success: boolean }>('/character/breakthrough', { characterId }).then((r) => r.data),
  },

  building: {
    upgrade: (buildingId: string) =>
      apiClient.post<{ success: boolean }>('/building/upgrade', { buildingId }).then((r) => r.data),
  },

  inventory: {
    getItems: () =>
      apiClient.get<{ items: InventoryItem[] }>('/inventory').then((r) => r.data.items),
  },

  codex: {
    getProgress: () =>
      apiClient.get<{ characters: CodexProgress; anomalies: CodexProgress }>('/codex').then((r) => r.data),
  },
};

export { TOKEN_KEY };
export default apiClient;
