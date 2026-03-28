import { describe, it, expect, beforeEach } from 'vitest';
import { AuthService } from './AuthService.js';
import { createTestDatabase } from '../db/database.js';
import { ConfigManager } from '../config/ConfigManager.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { CharacterRepository } from '../db/repositories/CharacterRepository.js';
import { InventoryRepository } from '../db/repositories/InventoryRepository.js';
import { BuildingRepository } from '../db/repositories/BuildingRepository.js';
import { CodexRepository } from '../db/repositories/CodexRepository.js';
import { UserRepository } from '../db/repositories/UserRepository.js';
import type Database from 'better-sqlite3';

describe('AuthService', () => {
  let db: Database.Database;
  let authService: AuthService;
  let config: ConfigManager;

  beforeEach(() => {
    db = createTestDatabase();
    ConfigManager.resetInstance();
    config = ConfigManager.getInstance();
    config.load();
    authService = new AuthService(db, config);
  });

  describe('register()', () => {
    it('should create user, player, and initial data', async () => {
      const result = await authService.register('testuser', 'password123');

      expect(result.token).toBeTruthy();
      expect(result.playerId).toBeTruthy();

      // Verify player was created with correct defaults
      const playerRepo = new PlayerRepository(db);
      const player = playerRepo.findById(result.playerId);
      expect(player).toBeDefined();
      expect(player!.erosion).toBe(0);
      expect(player!.max_erosion).toBe(100);
      expect(player!.ling_coins).toBe(0);
      expect(player!.yi_gan).toBe(0);
      expect(player!.current_chapter).toBe(1);
      expect(player!.current_stage).toBe(1);
    });

    it('should create initial character', async () => {
      const result = await authService.register('testuser', 'password123');
      const charRepo = new CharacterRepository(db);
      const chars = charRepo.findByPlayerId(result.playerId);
      expect(chars.length).toBe(1);
      expect(chars[0].character_template_id).toBe('char_1001');
    });

    it('should unlock initial character in codex', async () => {
      const result = await authService.register('testuser', 'password123');
      const codexRepo = new CodexRepository(db);
      expect(codexRepo.isUnlocked(result.playerId, 'character', 'char_1001')).toBe(true);
    });

    it('should create initial items', async () => {
      const result = await authService.register('testuser', 'password123');
      const invRepo = new InventoryRepository(db);
      const qty = invRepo.getItemQuantity(result.playerId, 'item_normal_gacha_ticket');
      expect(qty).toBe(10);
    });

    it('should create initial buildings', async () => {
      const result = await authService.register('testuser', 'password123');
      const buildRepo = new BuildingRepository(db);
      const buildings = buildRepo.findByPlayerId(result.playerId);
      expect(buildings.length).toBe(5);

      const buildingMap = new Map(buildings.map(b => [b.building_id, b.level]));
      expect(buildingMap.get('control_room')).toBe(1);
      expect(buildingMap.get('warehouse')).toBe(1);
      expect(buildingMap.get('training_room')).toBe(1);
      expect(buildingMap.get('alchemy_lab')).toBe(1);
      expect(buildingMap.get('research_lab')).toBe(1);
    });

    it('should reject duplicate username', async () => {
      await authService.register('testuser', 'password123');
      await expect(authService.register('testuser', 'otherpass')).rejects.toThrow('Username already taken');
    });

    it('should hash password (not store plaintext)', async () => {
      const result = await authService.register('testuser', 'password123');
      const userRepo = new UserRepository(db);
      const user = userRepo.findById(result.playerId);
      expect(user).toBeDefined();
      expect(user!.password_hash).not.toBe('password123');
      expect(user!.password_hash.startsWith('$2')).toBe(true);
    });
  });

  describe('login()', () => {
    it('should return token for valid credentials', async () => {
      await authService.register('testuser', 'password123');
      const result = await authService.login('testuser', 'password123');
      expect(result.token).toBeTruthy();
      expect(result.playerId).toBeTruthy();
    });

    it('should reject invalid username', async () => {
      await expect(authService.login('nonexistent', 'password123')).rejects.toThrow('Invalid username or password');
    });

    it('should reject wrong password', async () => {
      await authService.register('testuser', 'password123');
      await expect(authService.login('testuser', 'wrongpass')).rejects.toThrow('Invalid username or password');
    });

    it('should return same playerId as registration', async () => {
      const reg = await authService.register('testuser', 'password123');
      const login = await authService.login('testuser', 'password123');
      expect(login.playerId).toBe(reg.playerId);
    });
  });

  describe('verifyToken()', () => {
    it('should extract playerId from valid token', async () => {
      const reg = await authService.register('testuser', 'password123');
      const { playerId } = authService.verifyToken(reg.token);
      expect(playerId).toBe(reg.playerId);
    });

    it('should throw for invalid token', () => {
      expect(() => authService.verifyToken('invalid.token.here')).toThrow('Invalid or expired token');
    });

    it('should throw for empty token', () => {
      expect(() => authService.verifyToken('')).toThrow('Invalid or expired token');
    });

    it('should verify token from login as well', async () => {
      await authService.register('testuser', 'password123');
      const loginResult = await authService.login('testuser', 'password123');
      const { playerId } = authService.verifyToken(loginResult.token);
      expect(playerId).toBe(loginResult.playerId);
    });
  });
});
