import type { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';
import type { BreakthroughStage } from '@shared/types';

export interface CharacterRow {
  id: string;
  player_id: string;
  character_template_id: string;
  level: number;
  breakthrough_stage: BreakthroughStage;
  is_first_breakthrough: number;
  created_at: number;
}

export class CharacterRepository {
  constructor(private pool: Pool) {}

  async create(playerId: string, characterTemplateId: string): Promise<CharacterRow> {
    const id = uuidv4();
    await this.pool.query(
      'INSERT INTO player_characters (id, player_id, character_template_id) VALUES ($1, $2, $3)',
      [id, playerId, characterTemplateId]
    );
    return (await this.findById(id))!;
  }

  async findByPlayerId(playerId: string): Promise<CharacterRow[]> {
    const { rows } = await this.pool.query(
      'SELECT * FROM player_characters WHERE player_id = $1',
      [playerId]
    );
    return rows as CharacterRow[];
  }

  async findById(id: string): Promise<CharacterRow | undefined> {
    const { rows } = await this.pool.query(
      'SELECT * FROM player_characters WHERE id = $1',
      [id]
    );
    return rows[0] as CharacterRow | undefined;
  }

  async updateLevel(id: string, level: number): Promise<void> {
    await this.pool.query(
      'UPDATE player_characters SET level = $1 WHERE id = $2',
      [level, id]
    );
  }

  async updateBreakthroughStage(id: string, stage: BreakthroughStage, isFirstBreakthrough: boolean): Promise<void> {
    await this.pool.query(
      'UPDATE player_characters SET breakthrough_stage = $1, is_first_breakthrough = $2 WHERE id = $3',
      [stage, isFirstBreakthrough ? 1 : 0, id]
    );
  }
}
