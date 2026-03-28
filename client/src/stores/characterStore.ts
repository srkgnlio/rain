import { create } from 'zustand';
import { api } from '../api/apiClient';
import type { PlayerCharacter } from '@shared/types';

interface CharacterStore {
  characters: PlayerCharacter[];
  loading: boolean;
  error: string | null;
  fetchCharacters(): Promise<void>;
  levelUp(characterId: string): Promise<void>;
  breakthrough(characterId: string): Promise<void>;
}

export const useCharacterStore = create<CharacterStore>((set) => ({
  characters: [],
  loading: false,
  error: null,

  async fetchCharacters() {
    set({ loading: true, error: null });
    try {
      const characters = await api.player.getCharacters();
      set({ characters, loading: false });
    } catch (err) {
      set({ error: (err as Error).message, loading: false });
    }
  },

  async levelUp(characterId: string) {
    await api.character.levelUp(characterId);
    // Refresh character list after level up
    const characters = await api.player.getCharacters();
    set({ characters });
  },

  async breakthrough(characterId: string) {
    await api.character.breakthrough(characterId);
    // Refresh character list after breakthrough
    const characters = await api.player.getCharacters();
    set({ characters });
  },
}));
