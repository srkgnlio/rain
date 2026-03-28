import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fc from 'fast-check';
import type Database from 'better-sqlite3';
import { InventoryService } from './InventoryService.js';
import { InventoryRepository } from '../db/repositories/InventoryRepository.js';
import { createTestDatabase } from '../db/database.js';

// ─── Generators ───

/** Positive quantity: 1..1000 */
const quantityArb = fc.integer({ min: 1, max: 1000 });

// ─── Property 23: 背包物品增减往返一致性 ───
// Feature: rain-city-necropolis, Property 23: 背包物品增减往返一致性
// **Validates: Requirements 8.3, 8.4, 8.5**

describe('Property 23: 背包物品增减往返一致性', () => {
  let db: Database.Database;
  let inventoryRepo: InventoryRepository;
  let service: InventoryService;
  const playerId = 'pbt-player-inv';

  beforeEach(() => {
    db = createTestDatabase();
    inventoryRepo = new InventoryRepository(db);
    service = new InventoryService(inventoryRepo);

    // Create user and player for foreign key constraints
    db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
      playerId, 'pbt_inv_user', 'hash'
    );
    db.prepare(
      'INSERT INTO players (id, erosion, max_erosion, ling_coins, yi_gan, current_chapter, current_stage, highest_chapter, last_claim_ts) VALUES (?, 0, 100, 0, 0, 1, 1, 0, ?)'
    ).run(playerId, Math.floor(Date.now() / 1000));
  });

  afterEach(() => {
    db.close();
  });

  it('adding N items then removing N items results in quantity 0', () => {
    let counter = 0;

    fc.assert(
      fc.property(quantityArb, (quantity) => {
        // Use a unique item ID per iteration to avoid cross-iteration state
        const itemId = `item_roundtrip_${counter++}`;

        // Start fresh: quantity should be 0
        expect(service.getItemQuantity(playerId, itemId)).toBe(0);

        // Add N items
        service.addItem(playerId, itemId, quantity);
        expect(service.getItemQuantity(playerId, itemId)).toBe(quantity);

        // Remove N items — should restore to 0
        service.removeItem(playerId, itemId, quantity);
        expect(service.getItemQuantity(playerId, itemId)).toBe(0);
      }),
      { numRuns: 100 },
    );
  });

  it('removing more than held quantity throws an error', () => {
    let counter = 0;

    fc.assert(
      fc.property(
        quantityArb,
        fc.integer({ min: 1, max: 1000 }),
        (addQty, extraQty) => {
          const itemId = `item_overremove_${counter++}`;

          // Add some items
          service.addItem(playerId, itemId, addQty);

          const removeQty = addQty + extraQty; // always > addQty

          // Attempting to remove more than held should throw
          expect(() => service.removeItem(playerId, itemId, removeQty)).toThrow(
            /Insufficient item quantity/
          );
        },
      ),
      { numRuns: 100 },
    );
  });

  it('after a failed removal, the quantity remains unchanged', () => {
    let counter = 0;

    fc.assert(
      fc.property(
        quantityArb,
        fc.integer({ min: 1, max: 1000 }),
        (addQty, extraQty) => {
          const itemId = `item_failsafe_${counter++}`;

          // Add some items
          service.addItem(playerId, itemId, addQty);
          const qtyBefore = service.getItemQuantity(playerId, itemId);

          const removeQty = addQty + extraQty; // always > addQty

          // Attempt over-removal (should throw)
          try {
            service.removeItem(playerId, itemId, removeQty);
          } catch {
            // expected
          }

          // Quantity must remain unchanged
          expect(service.getItemQuantity(playerId, itemId)).toBe(qtyBefore);
        },
      ),
      { numRuns: 100 },
    );
  });
});
