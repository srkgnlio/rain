import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Pool } from 'pg';
import { UserRepository } from '../db/repositories/UserRepository.js';
import { PlayerRepository } from '../db/repositories/PlayerRepository.js';
import { CharacterRepository } from '../db/repositories/CharacterRepository.js';
import { InventoryRepository } from '../db/repositories/InventoryRepository.js';
import { BuildingRepository } from '../db/repositories/BuildingRepository.js';
import { CodexRepository } from '../db/repositories/CodexRepository.js';
import { ConfigManager } from '../config/ConfigManager.js';

const JWT_SECRET = process.env.JWT_SECRET || 'rain-city-necropolis-dev-secret';
const JWT_EXPIRES_IN = '7d';
const BCRYPT_COST = 10;

export class AuthService {
  private userRepo: UserRepository;
  private playerRepo: PlayerRepository;
  private characterRepo: CharacterRepository;
  private inventoryRepo: InventoryRepository;
  private buildingRepo: BuildingRepository;
  private codexRepo: CodexRepository;
  private config: ConfigManager;

  constructor(pool: Pool, config?: ConfigManager) {
    this.userRepo = new UserRepository(pool);
    this.playerRepo = new PlayerRepository(pool);
    this.characterRepo = new CharacterRepository(pool);
    this.inventoryRepo = new InventoryRepository(pool);
    this.buildingRepo = new BuildingRepository(pool);
    this.codexRepo = new CodexRepository(pool);
    this.config = config ?? ConfigManager.getInstance();
  }

  async register(username: string, password: string): Promise<{ token: string; playerId: string }> {
    // Validate username uniqueness
    const existing = await this.userRepo.findByUsername(username);
    if (existing) {
      throw new Error('Username already taken');
    }

    // Hash password with bcrypt
    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

    // Create user
    const user = await this.userRepo.createUser(username, passwordHash);
    const playerId = user.id;

    // Create player record (defaults from DB: erosion=0, max_erosion=100, etc.)
    await this.playerRepo.create(playerId);

    // Load startup rewards config
    const rewards = this.config.getStartupRewards();

    // Create initial character and unlock in codex
    await this.characterRepo.create(playerId, rewards.initial_character);
    await this.codexRepo.unlock(playerId, 'character', rewards.initial_character);

    // Create initial items
    for (const item of rewards.initial_items) {
      await this.inventoryRepo.addItem(playerId, item.item_id, item.quantity);
    }

    // Create initial building levels
    for (const [buildingId, level] of Object.entries(rewards.initial_building_levels)) {
      await this.buildingRepo.create(playerId, buildingId, level);
    }

    // Sign JWT
    const token = this.signToken(playerId);

    return { token, playerId };
  }

  async login(username: string, password: string): Promise<{ token: string; playerId: string }> {
    const user = await this.userRepo.findByUsername(username);
    if (!user) {
      throw new Error('Invalid username or password');
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      throw new Error('Invalid username or password');
    }

    const token = this.signToken(user.id);
    return { token, playerId: user.id };
  }

  verifyToken(token: string): { playerId: string } {
    try {
      const payload = jwt.verify(token, JWT_SECRET) as { playerId: string };
      return { playerId: payload.playerId };
    } catch {
      throw new Error('Invalid or expired token');
    }
  }

  private signToken(playerId: string): string {
    return jwt.sign({ playerId }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
  }
}
