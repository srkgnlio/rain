import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useAuthStore } from './authStore';
import { usePlayerStore } from './playerStore';

/* ── Mock apiClient ── */
vi.mock('../api/apiClient', () => ({
  TOKEN_KEY: 'rain_city_token',
  api: {
    auth: {
      login: vi.fn(),
      register: vi.fn(),
    },
    player: {
      getProfile: vi.fn(),
    },
  },
}));

import { api, TOKEN_KEY } from '../api/apiClient';

describe('AuthStore', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({ token: null, playerId: null, isAuthenticated: false });
  });

  it('starts unauthenticated when no token in localStorage', () => {
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.token).toBeNull();
  });

  it('login sets token, playerId, and isAuthenticated', async () => {
    vi.mocked(api.auth.login).mockResolvedValueOnce({ token: 'tok123', playerId: 'p1' });
    await useAuthStore.getState().login('user', 'pass123');
    const state = useAuthStore.getState();
    expect(state.token).toBe('tok123');
    expect(state.playerId).toBe('p1');
    expect(state.isAuthenticated).toBe(true);
    expect(localStorage.getItem(TOKEN_KEY)).toBe('tok123');
  });

  it('register sets token, playerId, and isAuthenticated', async () => {
    vi.mocked(api.auth.register).mockResolvedValueOnce({ token: 'tok456', playerId: 'p2' });
    await useAuthStore.getState().register('newuser', 'pass123');
    const state = useAuthStore.getState();
    expect(state.token).toBe('tok456');
    expect(state.playerId).toBe('p2');
    expect(state.isAuthenticated).toBe(true);
  });

  it('logout clears token and sets isAuthenticated to false', async () => {
    // First login
    vi.mocked(api.auth.login).mockResolvedValueOnce({ token: 'tok', playerId: 'p1' });
    await useAuthStore.getState().login('user', 'pass123');
    expect(useAuthStore.getState().isAuthenticated).toBe(true);

    // Then logout
    useAuthStore.getState().logout();
    const state = useAuthStore.getState();
    expect(state.token).toBeNull();
    expect(state.playerId).toBeNull();
    expect(state.isAuthenticated).toBe(false);
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});

describe('PlayerStore', () => {
  beforeEach(() => {
    usePlayerStore.setState({
      playerData: null,
      erosionTier: 'safe',
      erosionPercent: 0,
      loading: false,
      error: null,
    });
  });

  it('fetchProfile loads player data and computes erosion tier', async () => {
    vi.mocked(api.player.getProfile).mockResolvedValueOnce({
      id: 'p1', erosion: 55, maxErosion: 100, lingCoins: 100,
      yiGan: 50, currentChapter: 1, currentStage: 1, highestChapter: 1, lastClaimTs: 0,
    });
    await usePlayerStore.getState().fetchProfile();
    const state = usePlayerStore.getState();
    expect(state.playerData?.id).toBe('p1');
    expect(state.erosionPercent).toBe(55);
    expect(state.erosionTier).toBe('danger');
    expect(state.loading).toBe(false);
  });

  it('updateAfterAction updates erosion tier correctly', () => {
    usePlayerStore.setState({
      playerData: {
        id: 'p1', erosion: 10, maxErosion: 100, lingCoins: 100,
        yiGan: 50, currentChapter: 1, currentStage: 1, highestChapter: 1, lastClaimTs: 0,
      },
      erosionTier: 'safe',
      erosionPercent: 10,
    });

    usePlayerStore.getState().updateAfterAction({ erosion: 75 });
    const state = usePlayerStore.getState();
    expect(state.erosionPercent).toBe(75);
    expect(state.erosionTier).toBe('entangled');
  });

  it('computes soul_shatter tier at 90%+ erosion', () => {
    usePlayerStore.setState({
      playerData: {
        id: 'p1', erosion: 0, maxErosion: 100, lingCoins: 0,
        yiGan: 0, currentChapter: 1, currentStage: 1, highestChapter: 1, lastClaimTs: 0,
      },
      erosionTier: 'safe',
      erosionPercent: 0,
    });

    usePlayerStore.getState().updateAfterAction({ erosion: 95 });
    expect(usePlayerStore.getState().erosionTier).toBe('soul_shatter');
  });

  it('fetchProfile sets error on failure', async () => {
    vi.mocked(api.player.getProfile).mockRejectedValueOnce(new Error('网络错误'));
    await usePlayerStore.getState().fetchProfile();
    const state = usePlayerStore.getState();
    expect(state.error).toBe('网络错误');
    expect(state.loading).toBe(false);
  });
});
