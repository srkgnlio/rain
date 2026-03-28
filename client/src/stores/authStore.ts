import { create } from 'zustand';
import { api, TOKEN_KEY } from '../api/apiClient';

interface AuthStore {
  token: string | null;
  playerId: string | null;
  isAuthenticated: boolean;
  login(username: string, password: string): Promise<void>;
  register(username: string, password: string): Promise<void>;
  logout(): void;
}

export const useAuthStore = create<AuthStore>((set) => ({
  token: localStorage.getItem(TOKEN_KEY),
  playerId: null,
  isAuthenticated: !!localStorage.getItem(TOKEN_KEY),

  async login(username: string, password: string) {
    const { token, playerId } = await api.auth.login(username, password);
    localStorage.setItem(TOKEN_KEY, token);
    set({ token, playerId, isAuthenticated: true });
  },

  async register(username: string, password: string) {
    const { token, playerId } = await api.auth.register(username, password);
    localStorage.setItem(TOKEN_KEY, token);
    set({ token, playerId, isAuthenticated: true });
  },

  logout() {
    localStorage.removeItem(TOKEN_KEY);
    set({ token: null, playerId: null, isAuthenticated: false });
  },
}));
