import { create } from 'zustand';
import { api } from '../api/apiClient';
import type { PlayerData, ErosionTier } from '@shared/types';

interface PlayerStore {
  playerData: PlayerData | null;
  erosionTier: ErosionTier;
  erosionPercent: number;
  loading: boolean;
  error: string | null;
  fetchProfile(): Promise<void>;
  updateAfterAction(partial: Partial<PlayerData>): void;
}

function computeErosionPercent(erosion: number, maxErosion: number): number {
  if (maxErosion <= 0) return 0;
  return Math.round((erosion / maxErosion) * 100);
}

function computeErosionTier(percent: number): ErosionTier {
  if (percent >= 90) return 'soul_shatter';
  if (percent >= 70) return 'entangled';
  if (percent >= 50) return 'danger';
  return 'safe';
}

export const usePlayerStore = create<PlayerStore>((set) => ({
  playerData: null,
  erosionTier: 'safe',
  erosionPercent: 0,
  loading: false,
  error: null,

  async fetchProfile() {
    set({ loading: true, error: null });
    try {
      const data = await api.player.getProfile();
      const percent = computeErosionPercent(data.erosion, data.maxErosion);
      set({
        playerData: data,
        erosionPercent: percent,
        erosionTier: computeErosionTier(percent),
        loading: false,
      });
    } catch (err) {
      set({ error: (err as Error).message, loading: false });
    }
  },

  updateAfterAction(partial: Partial<PlayerData>) {
    set((state) => {
      if (!state.playerData) return state;
      const updated = { ...state.playerData, ...partial };
      const percent = computeErosionPercent(updated.erosion, updated.maxErosion);
      return {
        playerData: updated,
        erosionPercent: percent,
        erosionTier: computeErosionTier(percent),
      };
    });
  },
}));
