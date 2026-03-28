import type { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';

export interface GachaLogRow {
  id: string;
  player_id: string;
  pool_id: string;
  result_character_id: string;
  result_rarity: string;
  is_new: number;
  created_at: number;
}

export interface NewbieTrackerRow {
  player_id: string;
  pull_count: number;
  got_ssr_or_above: number;
}

export class GachaLogRepository {
  constructor(private pool: Pool) {}

  async create(
    playerId: string,
    poolId: string,
    resultCharacterId: string,
    resultRarity: string,
    isNew: boolean
  ): Promise<void> {
    const id = uuidv4();
    await this.pool.query(
      'INSERT INTO gacha_logs (id, player_id, pool_id, result_character_id, result_rarity, is_new) VALUES ($1, $2, $3, $4, $5, $6)',
      [id, playerId, poolId, resultCharacterId, resultRarity, isNew ? 1 : 0]
    );
  }

  async getNewbiePoolTracker(playerId: string): Promise<NewbieTrackerRow | undefined> {
    const { rows } = await this.pool.query(
      'SELECT * FROM newbie_pool_tracker WHERE player_id = $1',
      [playerId]
    );
    return rows[0] as NewbieTrackerRow | undefined;
  }

  async updateNewbiePoolTracker(playerId: string, pullCount: number, gotSsrOrAbove: boolean): Promise<void> {
    await this.pool.query(
      `INSERT INTO newbie_pool_tracker (player_id, pull_count, got_ssr_or_above)
       VALUES ($1, $2, $3)
       ON CONFLICT(player_id) DO UPDATE SET pull_count = $2, got_ssr_or_above = $3`,
      [playerId, pullCount, gotSsrOrAbove ? 1 : 0]
    );
  }
}
