import type { Pool } from 'pg';

export interface PlayerRow {
  id: string;
  erosion: number;
  max_erosion: number;
  ling_coins: number;
  yi_gan: number;
  current_chapter: number;
  current_stage: number;
  highest_chapter: number;
  last_claim_ts: number;
  created_at: number;
  updated_at: number;
}

export class PlayerRepository {
  constructor(private pool: Pool) {}

  async create(id: string): Promise<PlayerRow> {
    await this.pool.query('INSERT INTO players (id) VALUES ($1)', [id]);
    return (await this.findById(id))!;
  }

  async findById(id: string): Promise<PlayerRow | undefined> {
    const { rows } = await this.pool.query('SELECT * FROM players WHERE id = $1', [id]);
    return rows[0] as PlayerRow | undefined;
  }

  async update(id: string, data: Partial<Omit<PlayerRow, 'id' | 'created_at'>>): Promise<void> {
    const entries = Object.entries(data).filter(([k]) => k !== 'updated_at');
    if (entries.length === 0) return;

    const setClauses: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    for (const [key, value] of entries) {
      setClauses.push(`${key} = $${paramIndex}`);
      values.push(value);
      paramIndex++;
    }
    setClauses.push(`updated_at = EXTRACT(EPOCH FROM NOW())::INT`);
    values.push(id);

    await this.pool.query(
      `UPDATE players SET ${setClauses.join(', ')} WHERE id = $${paramIndex}`,
      values
    );
  }

  async updateResources(id: string, lingCoins: number, yiGan: number): Promise<void> {
    await this.pool.query(
      `UPDATE players SET ling_coins = ling_coins + $1, yi_gan = yi_gan + $2, updated_at = EXTRACT(EPOCH FROM NOW())::INT WHERE id = $3`,
      [lingCoins, yiGan, id]
    );
  }
}
