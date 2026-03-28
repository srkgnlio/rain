import type { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';

export interface UserRow {
  id: string;
  username: string;
  password_hash: string;
  created_at: number;
}

export class UserRepository {
  constructor(private pool: Pool) {}

  async createUser(username: string, passwordHash: string): Promise<UserRow> {
    const id = uuidv4();
    await this.pool.query(
      'INSERT INTO users (id, username, password_hash) VALUES ($1, $2, $3)',
      [id, username, passwordHash]
    );
    return (await this.findById(id))!;
  }

  async findByUsername(username: string): Promise<UserRow | undefined> {
    const { rows } = await this.pool.query('SELECT * FROM users WHERE username = $1', [username]);
    return rows[0] as UserRow | undefined;
  }

  async findById(id: string): Promise<UserRow | undefined> {
    const { rows } = await this.pool.query('SELECT * FROM users WHERE id = $1', [id]);
    return rows[0] as UserRow | undefined;
  }
}
