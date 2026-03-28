import type { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';

export interface InventoryRow {
  id: string;
  player_id: string;
  item_template_id: string;
  quantity: number;
}

export class InventoryRepository {
  constructor(private pool: Pool) {}

  async addItem(playerId: string, itemTemplateId: string, quantity: number): Promise<void> {
    const id = uuidv4();
    await this.pool.query(
      `INSERT INTO player_inventory (id, player_id, item_template_id, quantity)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT(player_id, item_template_id) DO UPDATE SET quantity = player_inventory.quantity + $4`,
      [id, playerId, itemTemplateId, quantity]
    );
  }

  async removeItem(playerId: string, itemTemplateId: string, quantity: number): Promise<void> {
    const current = await this.getItemQuantity(playerId, itemTemplateId);
    if (current < quantity) {
      throw new Error(`Insufficient item quantity: have ${current}, need ${quantity}`);
    }
    await this.pool.query(
      'UPDATE player_inventory SET quantity = quantity - $1 WHERE player_id = $2 AND item_template_id = $3',
      [quantity, playerId, itemTemplateId]
    );
  }

  async getItems(playerId: string): Promise<InventoryRow[]> {
    const { rows } = await this.pool.query(
      'SELECT * FROM player_inventory WHERE player_id = $1 AND quantity > 0',
      [playerId]
    );
    return rows as InventoryRow[];
  }

  async getItemQuantity(playerId: string, itemTemplateId: string): Promise<number> {
    const { rows } = await this.pool.query(
      'SELECT quantity FROM player_inventory WHERE player_id = $1 AND item_template_id = $2',
      [playerId, itemTemplateId]
    );
    return rows[0]?.quantity ?? 0;
  }
}
