import type { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';

export interface BuildingRow {
  id: string;
  player_id: string;
  building_id: string;
  level: number;
}

export class BuildingRepository {
  constructor(private pool: Pool) {}

  async create(playerId: string, buildingId: string, level: number = 1): Promise<BuildingRow> {
    const id = uuidv4();
    await this.pool.query(
      'INSERT INTO player_buildings (id, player_id, building_id, level) VALUES ($1, $2, $3, $4)',
      [id, playerId, buildingId, level]
    );
    return { id, player_id: playerId, building_id: buildingId, level };
  }

  async findByPlayerId(playerId: string): Promise<BuildingRow[]> {
    const { rows } = await this.pool.query(
      'SELECT * FROM player_buildings WHERE player_id = $1',
      [playerId]
    );
    return rows as BuildingRow[];
  }

  async updateLevel(playerId: string, buildingId: string, level: number): Promise<void> {
    await this.pool.query(
      'UPDATE player_buildings SET level = $1 WHERE player_id = $2 AND building_id = $3',
      [level, playerId, buildingId]
    );
  }
}
