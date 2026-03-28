import { create } from 'zustand';
import { api } from '../api/apiClient';
import type { IdleResult } from '@shared/types';

interface IdleStore {
  idleRewards: IdleResult | null;
  estimatedRewards: { lingCoins: number; yiGan: number };
  claimRewards(): Promise<IdleResult>;
  startEstimationTimer(): void;
  stopEstimationTimer(): void;
}

let estimationInterval: ReturnType<typeof setInterval> | null = null;

export const useIdleStore = create<IdleStore>((set) => ({
  idleRewards: null,
  estimatedRewards: { lingCoins: 0, yiGan: 0 },

  async claimRewards() {
    const result = await api.idle.claimRewards();
    set({ idleRewards: result, estimatedRewards: { lingCoins: 0, yiGan: 0 } });
    return result;
  },

  startEstimationTimer() {
    if (estimationInterval) return;
    estimationInterval = setInterval(() => {
      set((state) => ({
        estimatedRewards: {
          lingCoins: state.estimatedRewards.lingCoins + 1,
          yiGan: state.estimatedRewards.yiGan + 1,
        },
      }));
    }, 1000);
  },

  stopEstimationTimer() {
    if (estimationInterval) {
      clearInterval(estimationInterval);
      estimationInterval = null;
    }
  },
}));
