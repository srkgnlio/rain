import { create } from 'zustand';
import { api } from '../api/apiClient';
import type { InventoryItem } from '@shared/types';

interface InventoryStore {
  items: InventoryItem[];
  loading: boolean;
  error: string | null;
  fetchItems(): Promise<void>;
  getItemsByCategory(category: string): InventoryItem[];
}

export const useInventoryStore = create<InventoryStore>((set, get) => ({
  items: [],
  loading: false,
  error: null,

  async fetchItems() {
    set({ loading: true, error: null });
    try {
      const items = await api.inventory.getItems();
      set({ items, loading: false });
    } catch (err) {
      set({ error: (err as Error).message, loading: false });
    }
  },

  getItemsByCategory(category: string): InventoryItem[] {
    return get().items.filter((item) => item.itemTemplateId.startsWith(category));
  },
}));
