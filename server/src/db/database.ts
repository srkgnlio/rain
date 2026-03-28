import pg from 'pg';

const { Pool } = pg;

let pool: pg.Pool | null = null;

/**
 * 获取 PostgreSQL 连接池（单例）
 */
export function getPool(): pg.Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL || 'postgresql://rain:rain123@localhost:5432/rain_city',
      max: 20,
      idleTimeoutMillis: 30000,
    });
  }
  return pool;
}

/**
 * 初始化数据库表结构（9张表）
 */
export async function initializeDatabase(p?: pg.Pool): Promise<void> {
  const db = p || getPool();

  await db.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (EXTRACT(EPOCH FROM NOW())::INT)
    );

    CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY,
      erosion INTEGER NOT NULL DEFAULT 0,
      max_erosion INTEGER NOT NULL DEFAULT 100,
      ling_coins INTEGER NOT NULL DEFAULT 0,
      yi_gan INTEGER NOT NULL DEFAULT 0,
      current_chapter INTEGER NOT NULL DEFAULT 1,
      current_stage INTEGER NOT NULL DEFAULT 1,
      highest_chapter INTEGER NOT NULL DEFAULT 0,
      last_claim_ts INTEGER NOT NULL DEFAULT (EXTRACT(EPOCH FROM NOW())::INT),
      created_at INTEGER NOT NULL DEFAULT (EXTRACT(EPOCH FROM NOW())::INT),
      updated_at INTEGER NOT NULL DEFAULT (EXTRACT(EPOCH FROM NOW())::INT),
      FOREIGN KEY (id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS player_characters (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL,
      character_template_id TEXT NOT NULL,
      level INTEGER NOT NULL DEFAULT 1,
      breakthrough_stage TEXT NOT NULL DEFAULT 'fanqu',
      is_first_breakthrough INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (EXTRACT(EPOCH FROM NOW())::INT),
      FOREIGN KEY (player_id) REFERENCES players(id)
    );

    CREATE TABLE IF NOT EXISTS player_inventory (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL,
      item_template_id TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (player_id) REFERENCES players(id),
      UNIQUE(player_id, item_template_id)
    );

    CREATE TABLE IF NOT EXISTS player_buildings (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL,
      building_id TEXT NOT NULL,
      level INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (player_id) REFERENCES players(id),
      UNIQUE(player_id, building_id)
    );

    CREATE TABLE IF NOT EXISTS player_codex (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL,
      entry_type TEXT NOT NULL,
      entry_id TEXT NOT NULL,
      unlocked_at INTEGER NOT NULL DEFAULT (EXTRACT(EPOCH FROM NOW())::INT),
      FOREIGN KEY (player_id) REFERENCES players(id),
      UNIQUE(player_id, entry_type, entry_id)
    );

    CREATE TABLE IF NOT EXISTS gacha_logs (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL,
      pool_id TEXT NOT NULL,
      result_character_id TEXT NOT NULL,
      result_rarity TEXT NOT NULL,
      is_new INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (EXTRACT(EPOCH FROM NOW())::INT),
      FOREIGN KEY (player_id) REFERENCES players(id)
    );

    CREATE TABLE IF NOT EXISTS resource_logs (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      amount INTEGER NOT NULL,
      reason TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (EXTRACT(EPOCH FROM NOW())::INT),
      FOREIGN KEY (player_id) REFERENCES players(id)
    );

    CREATE TABLE IF NOT EXISTS newbie_pool_tracker (
      player_id TEXT PRIMARY KEY,
      pull_count INTEGER NOT NULL DEFAULT 0,
      got_ssr_or_above INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (player_id) REFERENCES players(id)
    );
  `);

  // Create indexes (IF NOT EXISTS is implicit for CREATE INDEX in PG 9.5+)
  const indexes = [
    'CREATE INDEX IF NOT EXISTS idx_pc_pid ON player_characters(player_id)',
    'CREATE INDEX IF NOT EXISTS idx_pi_pid ON player_inventory(player_id)',
    'CREATE INDEX IF NOT EXISTS idx_pb_pid ON player_buildings(player_id)',
    'CREATE INDEX IF NOT EXISTS idx_pcodex_pid ON player_codex(player_id)',
    'CREATE INDEX IF NOT EXISTS idx_gl_pid ON gacha_logs(player_id)',
    'CREATE INDEX IF NOT EXISTS idx_rl_pid ON resource_logs(player_id)',
  ];
  for (const idx of indexes) {
    await db.query(idx);
  }
}

/**
 * 关闭连接池
 */
export async function closeDatabase(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

// Re-export Pool type for repositories
export type { Pool } from 'pg';
