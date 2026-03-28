import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { InventoryService } from './InventoryService.js';
import { InventoryRepository } from '../db/repositories/InventoryRepository.js';
import { createTestDatabase } from '../db/database.js';
import type Database from 'better-sqlite3';

describe('InventoryService', () => {
  let db: Database.Database;
  let inventoryRepo: InventoryRepository;
  let service: InventoryService;
  const playerId = 'test-player-1';

  beforeEach(() => {
    db = createTestDatabase();
    inventoryRepo = new InventoryRepository(db);
    service = new InventoryService(inventoryRepo);

    // Create user and player for foreign key constraints
    db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
      playerId, 'testuser', 'hash'
    );
    db.prepare(
      'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, 0, 100, 0, 0, 1, 1, 0, ?)'
    ).run(playerId, Math.floor(Date.now() / 1000));
  });

  afterEach(() => {
    db.close();
  });

  // ─── addItem ───

  describe('addItem', () => {
    it('adds a new item to inventory', () => {
      service.addItem(playerId, 'item_sword', 3);
      expect(service.getItemQuantity(playerId, 'item_sword')).toBe(3);
    });

    it('increases quantity for existing item', () => {
      service.addItem(playerId, 'item_sword', 3);
      service.addItem(playerId, 'item_sword', 2);
      expect(service.getItemQuantity(playerId, 'item_sword')).toBe(5);
    });

    it('handles multiple different items', () => {
      service.addItem(playerId, 'item_sword', 3);
      service.addItem(playerId, 'item_shield', 1);
      expect(service.getItemQuantity(playerId, 'item_sword')).toBe(3);
      expect(service.getItemQuantity(playerId, 'item_shield')).toBe(1);
    });

    it('throws for non-positive quantity', () => {
      expect(() => service.addItem(playerId, 'item_sword', 0)).toThrow('Quantity must be positive');
      expect(() => service.addItem(playerId, 'item_sword', -1)).toThrow('Quantity must be positive');
    });
  });

  // ─── removeItem ───

  describe('removeItem', () => {
    it('removes items when quantity is sufficient', () => {
      service.addItem(playerId, 'item_sword', 5);
      service.removeItem(playerId, 'item_sword', 3);
      expect(service.getItemQuantity(playerId, 'item_sword')).toBe(2);
    });

    it('removes exact quantity leaving zero', () => {
      service.addItem(playerId, 'item_sword', 5);
      service.removeItem(playerId, 'item_sword', 5);
      expect(service.getItemQuantity(playerId, 'item_sword')).toBe(0);
    });

    it('throws when quantity is insufficient', () => {
      service.addItem(playerId, 'item_sword', 2);
      expect(() => service.removeItem(playerId, 'item_sword', 5)).toThrow(
        'Insufficient item quantity: have 2, need 5'
      );
    });

    it('throws when item does not exist', () => {
      expect(() => service.removeItem(playerId, 'nonexistent', 1)).toThrow(
        'Insufficient item quantity: have 0, need 1'
      );
    });

    it('throws for non-positive quantity', () => {
      expect(() => service.removeItem(playerId, 'item_sword', 0)).toThrow('Quantity must be positive');
    });

    it('does not modify quantity on failure', () => {
      service.addItem(playerId, 'item_sword', 3);
      expect(() => service.removeItem(playerId, 'item_sword', 5)).toThrow();
      expect(service.getItemQuantity(playerId, 'item_sword')).toBe(3);
    });
  });

  // ─── getItems ───

  describe('getItems', () => {
    it('returns empty array for player with no items', () => {
      expect(service.getItems(playerId)).toEqual([]);
    });

    it('returns all items with correct shape', () => {
      service.addItem(playerId, 'item_sword', 3);
      service.addItem(playerId, 'item_shield', 1);
      const items = service.getItems(playerId);
      expect(items).toHaveLength(2);
      expect(items).toEqual(
        expect.arrayContaining([
          { itemTemplateId: 'item_sword', quantity: 3 },
          { itemTemplateId: 'item_shield', quantity: 1 },
        ])
      );
    });

    it('excludes items with zero quantity', () => {
      service.addItem(playerId, 'item_sword', 3);
      service.removeItem(playerId, 'item_sword', 3);
      const items = service.getItems(playerId);
      expect(items).toHaveLength(0);
    });
  });

  // ─── getItemQuantity ───

  describe('getItemQuantity', () => {
    it('returns 0 for non-existent item', () => {
      expect(service.getItemQuantity(playerId, 'nonexistent')).toBe(0);
    });

    it('returns correct quantity after add', () => {
      service.addItem(playerId, 'item_sword', 7);
      expect(service.getItemQuantity(playerId, 'item_sword')).toBe(7);
    });
  });

  // ─── hasEnough ───

  describe('hasEnough', () => {
    it('returns false when item does not exist', () => {
      expect(service.hasEnough(playerId, 'nonexistent', 1)).toBe(false);
    });

    it('returns true when quantity is sufficient', () => {
      service.addItem(playerId, 'item_sword', 5);
      expect(service.hasEnough(playerId, 'item_sword', 5)).toBe(true);
      expect(service.hasEnough(playerId, 'item_sword', 3)).toBe(true);
    });

    it('returns false when quantity is insufficient', () => {
      service.addItem(playerId, 'item_sword', 2);
      expect(service.hasEnough(playerId, 'item_sword', 3)).toBe(false);
    });

    it('returns true for zero quantity check', () => {
      expect(service.hasEnough(playerId, 'item_sword', 0)).toBe(true);
    });
  });
});
