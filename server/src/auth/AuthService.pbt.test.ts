import { describe, it, expect, beforeEach } from 'vitest';
import fc from 'fast-check';
import type Database from 'better-sqlite3';
import { AuthService } from './AuthService.js';
import { createTestDatabase } from '../db/database.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { CharacterRepository } from '../db/repositories/CharacterRepository.js';
import { InventoryRepository } from '../db/repositories/InventoryRepository.js';
import { BuildingRepository } from '../db/repositories/BuildingRepository.js';
import { CodexRepository } from '../db/repositories/CodexRepository.js';
import { UserRepository } from '../db/repositories/UserRepository.js';

// ─── Generators ───

/** Valid username: 3-20 alphanumeric characters */
const usernameArb = fc.stringOf(
  fc.constantFrom(
    ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('')
  ),
  { minLength: 3, maxLength: 20 },
);

/** Valid password: 6+ characters (printable ASCII) */
const passwordArb = fc.stringOf(
  fc.constantFrom(
    ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*'.split('')
  ),
  { minLength: 6, maxLength: 30 },
);

// ─── Property 1: 新玩家初始化数据正确 ───
// Feature: rain-city-necropolis, Property 1: 新玩家初始化数据正确
// **Validates: Requirements 1.6, 2.1, 2.2**

describe('Property 1: 新玩家初始化数据正确', () => {
  let db: Database.Database;
  let config: ConfigManager;
  let authService: AuthService;

  beforeEach(() => {
    db = createTestDatabase();
    ConfigManager.resetInstance();
    config = ConfigManager.getInstance();
    config.load();
    authService = new AuthService(db, config);
  });

  it('registered player has correct initial data for any valid username/password', { timeout: 120_000 }, async () => {
    // Use a counter to ensure unique usernames across iterations
    let counter = 0;

    await fc.assert(
      fc.asyncProperty(usernameArb, passwordArb, async (username, password) => {
        // Make username unique per iteration
        const uniqueUsername = `${username}_${counter++}`;

        const { playerId } = await authService.register(uniqueUsername, password);

        // Verify player base data
        const playerRepo = new PlayerRepository(db);
        const player = playerRepo.findById(playerId);
        expect(player).toBeDefined();
        expect(player!.erosion).toBe(0);
        expect(player!.max_erosion).toBe(100);
        expect(player!.ling_coins).toBe(0);
        expect(player!.yi_gan).toBe(0);
        expect(player!.current_chapter).toBe(1);
        expect(player!.current_stage).toBe(1);

        // Verify initial character exists (char_1001 from config)
        const charRepo = new CharacterRepository(db);
        const chars = charRepo.findByPlayerId(playerId);
        expect(chars.length).toBe(1);
        expect(chars[0].character_template_id).toBe('char_1001');

        // Verify initial items (10 normal gacha tickets)
        const invRepo = new InventoryRepository(db);
        const ticketQty = invRepo.getItemQuantity(playerId, 'item_normal_gacha_ticket');
        expect(ticketQty).toBe(10);

        // Verify initial buildings (5 buildings at level 1)
        const buildRepo = new BuildingRepository(db);
        const buildings = buildRepo.findByPlayerId(playerId);
        expect(buildings.length).toBe(5);
        const buildingMap = new Map(buildings.map(b => [b.building_id, b.level]));
        expect(buildingMap.get('control_room')).toBe(1);
        expect(buildingMap.get('warehouse')).toBe(1);
        expect(buildingMap.get('training_room')).toBe(1);
        expect(buildingMap.get('alchemy_lab')).toBe(1);
        expect(buildingMap.get('research_lab')).toBe(1);

        // Verify character is unlocked in codex
        const codexRepo = new CodexRepository(db);
        expect(codexRepo.isUnlocked(playerId, 'character', 'char_1001')).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});


// ─── Property 2: 注册-登录往返一致性 ───
// Feature: rain-city-necropolis, Property 2: 注册-登录往返一致性
// **Validates: Requirements 1.1, 1.3, 1.4**

describe('Property 2: 注册-登录往返一致性', () => {
  let db: Database.Database;
  let config: ConfigManager;
  let authService: AuthService;

  beforeEach(() => {
    db = createTestDatabase();
    ConfigManager.resetInstance();
    config = ConfigManager.getInstance();
    config.load();
    authService = new AuthService(db, config);
  });

  it('register then login with same credentials returns same playerId and verifiable token', { timeout: 120_000 }, async () => {
    let counter = 0;

    await fc.assert(
      fc.asyncProperty(usernameArb, passwordArb, async (username, password) => {
        const uniqueUsername = `${username}_${counter++}`;

        // Register should succeed and return a token + playerId
        const regResult = await authService.register(uniqueUsername, password);
        expect(regResult.token).toBeDefined();
        expect(regResult.playerId).toBeDefined();

        // Login with same credentials should succeed
        const loginResult = await authService.login(uniqueUsername, password);
        expect(loginResult.token).toBeDefined();
        expect(loginResult.playerId).toBe(regResult.playerId);

        // Token from login should be verifiable
        const verified = authService.verifyToken(loginResult.token);
        expect(verified.playerId).toBe(regResult.playerId);

        // Login with wrong password should fail
        const wrongPassword = password + '_wrong';
        await expect(authService.login(uniqueUsername, wrongPassword)).rejects.toThrow();
      }),
      { numRuns: 100 },
    );
  });
});

// ─── Property 3: 重复用户名注册拒绝 ───
// Feature: rain-city-necropolis, Property 3: 重复用户名注册拒绝
// **Validates: Requirements 1.2**

describe('Property 3: 重复用户名注册拒绝', () => {
  let db: Database.Database;
  let config: ConfigManager;
  let authService: AuthService;

  beforeEach(() => {
    db = createTestDatabase();
    ConfigManager.resetInstance();
    config = ConfigManager.getInstance();
    config.load();
    authService = new AuthService(db, config);
  });

  it('registering the same username twice should throw on the second attempt without affecting the original account', { timeout: 120_000 }, async () => {
    let counter = 0;

    await fc.assert(
      fc.asyncProperty(usernameArb, passwordArb, passwordArb, async (username, password1, password2) => {
        const uniqueUsername = `${username}_${counter++}`;

        // First registration should succeed
        const firstResult = await authService.register(uniqueUsername, password1);
        expect(firstResult.playerId).toBeDefined();

        // Second registration with same username should throw
        await expect(authService.register(uniqueUsername, password2)).rejects.toThrow('Username already taken');

        // Original account should still be intact - login with first password works
        const loginResult = await authService.login(uniqueUsername, password1);
        expect(loginResult.playerId).toBe(firstResult.playerId);
      }),
      { numRuns: 100 },
    );
  });
});

// ─── Property 4: 密码哈希存储 ───
// Feature: rain-city-necropolis, Property 4: 密码哈希存储
// **Validates: Requirements 1.5**

describe('Property 4: 密码哈希存储', () => {
  let db: Database.Database;
  let config: ConfigManager;
  let authService: AuthService;

  beforeEach(() => {
    db = createTestDatabase();
    ConfigManager.resetInstance();
    config = ConfigManager.getInstance();
    config.load();
    authService = new AuthService(db, config);
  });

  it('stored password_hash should never equal plaintext password and should be bcrypt format', { timeout: 120_000 }, async () => {
    let counter = 0;

    await fc.assert(
      fc.asyncProperty(usernameArb, passwordArb, async (username, password) => {
        const uniqueUsername = `${username}_${counter++}`;

        await authService.register(uniqueUsername, password);

        // Query the stored user directly from the database
        const userRepo = new UserRepository(db);
        const user = userRepo.findByUsername(uniqueUsername);
        expect(user).toBeDefined();

        // password_hash must NOT equal the plaintext password
        expect(user!.password_hash).not.toBe(password);

        // password_hash should start with '$2' (bcrypt prefix)
        expect(user!.password_hash.startsWith('$2')).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
