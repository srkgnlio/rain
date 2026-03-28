import type { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';

export interface CodexRow {
  id: string;
  player_id: string;
  entry_type: 'character' | 'anomaly';
  entry_id: string;
  unlocked_at: number;
}

export class CodexRepository {
  constructor(private pool: Pool) {}

  /**
   * 解锁图鉴条目（幂等操作，重复解锁不报错）
   */
  async unlock(playerId: string, entryType: 'character' | 'anomaly', entryId: string): Promise<void> {
    const id = uuidv4();
    await this.pool.query(
      `INSERT INTO player_codex (id, player_id, entry_type, entry_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT(player_id, entry_type, entry_id) DO NOTHING`,
      [id, playerId, entryType, entryId]
    );
  }

  async getProgress(playerId: string, entryType: 'character' | 'anomaly'): Promise<CodexRow[]> {
    const { rows } = await this.pool.query(
      'SELECT * FROM player_codex WHERE player_id = $1 AND entry_type = $2',
      [playerId, entryType]
    );
    return rows as CodexRow[];
  }

  async isUnlocked(playerId: string, entryType: 'character' | 'anomaly', entryId: string): Promise<boolean> {
    const { rows } = await this.pool.query(
      'SELECT 1 FROM player_codex WHERE player_id = $1 AND entry_type = $2 AND entry_id = $3',
      [playerId, entryType, entryId]
    );
    return rows.length > 0;
  }
}
