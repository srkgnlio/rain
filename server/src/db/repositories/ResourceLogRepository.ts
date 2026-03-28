import type { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';

export interface ResourceLogRow {
  id: string;
  player_id: string;
  resource_type: string;
  amount: number;
  reason: string;
  created_at: number;
}

export class ResourceLogRepository {
  constructor(private pool: Pool) {}

  async create(playerId: string, resourceType: string, amount: number, reason: string): Promise<void> {
    const id = uuidv4();
    await this.pool.query(
      'INSERT INTO resource_logs (id, player_id, resource_type, amount, reason) VALUES ($1, $2, $3, $4, $5)',
      [id, playerId, resourceType, amount, reason]
    );
  }
}
