import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDatabase } from './database.js';
import {
  UserRepository,
  PlayerRepository,
  CharacterRepository,
  InventoryRepository,
  BuildingRepository,
  CodexRepository,
  GachaLogRepository,
  ResourceLogRepository,
} from './repositories/index.js';
import type Database from 'better-sqlite3';

describe('Database initialization', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = createTestDatabase();
  });

  it('creates all 9 tables', () => {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
      .all() as { name: string }[];
    const names = tables.map(t => t.name).sort();
    expect(names).toEqual([
      'gacha_logs',
      'newbie_pool_tracker',
      'player_buildings',
      'player_characters',
      'player_codex',
      'player_inventory',
      'players',
      'resource_logs',
      'users',
    ]);
  });
});

describe('UserRepository', () => {
  let db: Database.Database;
  let repo: UserRepository;

  beforeEach(() => {
    db = createTestDatabase();
    repo = new UserRepository(db);
  });

  it('creates and finds user by username', () => {
    const user = repo.createUser('testuser', 'hash123');
    expect(user.username).toBe('testuser');
    expect(user.password_hash).toBe('hash123');

    const found = repo.findByUsername('testuser');
    expect(found?.id).toBe(user.id);
  });

  it('finds user by id', () => {
    const user = repo.createUser('testuser', 'hash123');
    const found = repo.findById(user.id);
    expect(found?.username).toBe('testuser');
  });

  it('returns undefined for non-existent user', () => {
    expect(repo.findByUsername('nobody')).toBeUndefined();
    expect(repo.findById('no-id')).toBeUndefined();
  });

  it('rejects duplicate username', () => {
    repo.createUser('testuser', 'hash1');
    expect(() => repo.createUser('testuser', 'hash2')).toThrow();
  });
});

describe('PlayerRepository', () => {
  let db: Database.Database;
  let userRepo: UserRepository;
  let repo: PlayerRepository;
  let playerId: string;

  beforeEach(() => {
    db = createTestDatabase();
    userRepo = new UserRepository(db);
    repo = new PlayerRepository(db);
    const user = userRepo.createUser('player1', 'hash');
    playerId = user.id;
  });

  it('creates player with defaults', () => {
    const player = repo.create(playerId);
    expect(player.erosion).toBe(0);
    expect(player.max_erosion).toBe(100);
    expect(player.ling_coins).toBe(0);
    expect(player.yi_gan).toBe(0);
    expect(player.current_chapter).toBe(1);
    expect(player.current_stage).toBe(1);
    expect(player.highest_chapter).toBe(0);
  });

  it('updates player fields', () => {
    repo.create(playerId);
    repo.update(playerId, { erosion: 50, ling_coins: 1000 });
    const player = repo.findById(playerId);
    expect(player?.erosion).toBe(50);
    expect(player?.ling_coins).toBe(1000);
  });

  it('updates resources incrementally', () => {
    repo.create(playerId);
    repo.updateResources(playerId, 100, 50);
    repo.updateResources(playerId, 200, 30);
    const player = repo.findById(playerId);
    expect(player?.ling_coins).toBe(300);
    expect(player?.yi_gan).toBe(80);
  });
});

describe('CharacterRepository', () => {
  let db: Database.Database;
  let repo: CharacterRepository;
  let playerId: string;

  beforeEach(() => {
    db = createTestDatabase();
    const userRepo = new UserRepository(db);
    const playerRepo = new PlayerRepository(db);
    const user = userRepo.createUser('p1', 'h');
    playerId = user.id;
    playerRepo.create(playerId);
  });

  it('creates and finds characters', () => {
    repo = new CharacterRepository(db);
    const char = repo.create(playerId, 'char_001');
    expect(char.level).toBe(1);
    expect(char.breakthrough_stage).toBe('fanqu');

    const chars = repo.findByPlayerId(playerId);
    expect(chars).toHaveLength(1);
  });

  it('updates level and breakthrough', () => {
    repo = new CharacterRepository(db);
    const char = repo.create(playerId, 'char_001');
    repo.updateLevel(char.id, 40);
    repo.updateBreakthroughStage(char.id, 'tongan', true);

    const updated = repo.findById(char.id);
    expect(updated?.level).toBe(40);
    expect(updated?.breakthrough_stage).toBe('tongan');
    expect(updated?.is_first_breakthrough).toBe(1);
  });
});

describe('InventoryRepository', () => {
  let db: Database.Database;
  let repo: InventoryRepository;
  let playerId: string;

  beforeEach(() => {
    db = createTestDatabase();
    const userRepo = new UserRepository(db);
    const playerRepo = new PlayerRepository(db);
    const user = userRepo.createUser('p1', 'h');
    playerId = user.id;
    playerRepo.create(playerId);
    repo = new InventoryRepository(db);
  });

  it('adds and retrieves items', () => {
    repo.addItem(playerId, 'item_001', 5);
    expect(repo.getItemQuantity(playerId, 'item_001')).toBe(5);

    repo.addItem(playerId, 'item_001', 3);
    expect(repo.getItemQuantity(playerId, 'item_001')).toBe(8);
  });

  it('removes items', () => {
    repo.addItem(playerId, 'item_001', 10);
    repo.removeItem(playerId, 'item_001', 4);
    expect(repo.getItemQuantity(playerId, 'item_001')).toBe(6);
  });

  it('throws on insufficient quantity', () => {
    repo.addItem(playerId, 'item_001', 3);
    expect(() => repo.removeItem(playerId, 'item_001', 5)).toThrow('Insufficient');
  });

  it('returns 0 for non-existent item', () => {
    expect(repo.getItemQuantity(playerId, 'nope')).toBe(0);
  });
});

describe('BuildingRepository', () => {
  let db: Database.Database;
  let repo: BuildingRepository;
  let playerId: string;

  beforeEach(() => {
    db = createTestDatabase();
    const userRepo = new UserRepository(db);
    const playerRepo = new PlayerRepository(db);
    const user = userRepo.createUser('p1', 'h');
    playerId = user.id;
    playerRepo.create(playerId);
    repo = new BuildingRepository(db);
  });

  it('creates and finds buildings', () => {
    repo.create(playerId, 'control_room');
    repo.create(playerId, 'warehouse');
    const buildings = repo.findByPlayerId(playerId);
    expect(buildings).toHaveLength(2);
  });

  it('updates building level', () => {
    repo.create(playerId, 'control_room', 1);
    repo.updateLevel(playerId, 'control_room', 5);
    const buildings = repo.findByPlayerId(playerId);
    const cr = buildings.find(b => b.building_id === 'control_room');
    expect(cr?.level).toBe(5);
  });
});

describe('CodexRepository', () => {
  let db: Database.Database;
  let repo: CodexRepository;
  let playerId: string;

  beforeEach(() => {
    db = createTestDatabase();
    const userRepo = new UserRepository(db);
    const playerRepo = new PlayerRepository(db);
    const user = userRepo.createUser('p1', 'h');
    playerId = user.id;
    playerRepo.create(playerId);
    repo = new CodexRepository(db);
  });

  it('unlocks and checks entries (idempotent)', () => {
    repo.unlock(playerId, 'character', 'char_001');
    repo.unlock(playerId, 'character', 'char_001'); // idempotent
    expect(repo.isUnlocked(playerId, 'character', 'char_001')).toBe(true);
    expect(repo.isUnlocked(playerId, 'character', 'char_002')).toBe(false);
  });

  it('returns progress entries', () => {
    repo.unlock(playerId, 'character', 'c1');
    repo.unlock(playerId, 'character', 'c2');
    repo.unlock(playerId, 'anomaly', 'a1');
    expect(repo.getProgress(playerId, 'character')).toHaveLength(2);
    expect(repo.getProgress(playerId, 'anomaly')).toHaveLength(1);
  });
});

describe('GachaLogRepository', () => {
  let db: Database.Database;
  let repo: GachaLogRepository;
  let playerId: string;

  beforeEach(() => {
    db = createTestDatabase();
    const userRepo = new UserRepository(db);
    const playerRepo = new PlayerRepository(db);
    const user = userRepo.createUser('p1', 'h');
    playerId = user.id;
    playerRepo.create(playerId);
    repo = new GachaLogRepository(db);
  });

  it('creates gacha log entries', () => {
    repo.create(playerId, 'standard', 'char_001', 'SR', true);
    const logs = db.prepare('SELECT * FROM gacha_logs WHERE player_id = ?').all(playerId);
    expect(logs).toHaveLength(1);
  });

  it('manages newbie pool tracker', () => {
    expect(repo.getNewbiePoolTracker(playerId)).toBeUndefined();

    repo.updateNewbiePoolTracker(playerId, 5, false);
    let tracker = repo.getNewbiePoolTracker(playerId);
    expect(tracker?.pull_count).toBe(5);
    expect(tracker?.got_ssr_or_above).toBe(0);

    repo.updateNewbiePoolTracker(playerId, 10, true);
    tracker = repo.getNewbiePoolTracker(playerId);
    expect(tracker?.pull_count).toBe(10);
    expect(tracker?.got_ssr_or_above).toBe(1);
  });
});

describe('ResourceLogRepository', () => {
  let db: Database.Database;
  let repo: ResourceLogRepository;
  let playerId: string;

  beforeEach(() => {
    db = createTestDatabase();
    const userRepo = new UserRepository(db);
    const playerRepo = new PlayerRepository(db);
    const user = userRepo.createUser('p1', 'h');
    playerId = user.id;
    playerRepo.create(playerId);
    repo = new ResourceLogRepository(db);
  });

  it('creates resource log entries', () => {
    repo.create(playerId, 'ling_coins', 100, 'idle_claim');
    repo.create(playerId, 'yi_gan', 50, 'idle_claim');
    const logs = db.prepare('SELECT * FROM resource_logs WHERE player_id = ?').all(playerId);
    expect(logs).toHaveLength(2);
  });
});
