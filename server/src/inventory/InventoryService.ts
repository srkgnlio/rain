import type { InventoryItem } from '@shared/types.js';
import { InventoryRepository } from '../db/repositories/InventoryRepository.js';

/**
 * 背包系统服务
 * 封装 InventoryRepository，提供物品增减、查询和数量校验功能
 */
export class InventoryService {
  constructor(private inventoryRepo: InventoryRepository) {}

  /**
   * 添加物品到玩家背包，已有则增加数量
   */
  async addItem(playerId: string, itemId: string, quantity: number): Promise<void> {
    if (quantity <= 0) {
      throw new Error('Quantity must be positive');
    }
    await this.inventoryRepo.addItem(playerId, itemId, quantity);
  }

  /**
   * 从玩家背包移除物品，数量不足时抛出错误
   */
  async removeItem(playerId: string, itemId: string, quantity: number): Promise<void> {
    if (quantity <= 0) {
      throw new Error('Quantity must be positive');
    }
    if (!(await this.hasEnough(playerId, itemId, quantity))) {
      const current = await this.getItemQuantity(playerId, itemId);
      throw new Error(
        `Insufficient item quantity: have ${current}, need ${quantity}`
      );
    }
    await this.inventoryRepo.removeItem(playerId, itemId, quantity);
  }

  /**
   * 获取玩家所有物品
   */
  async getItems(playerId: string): Promise<InventoryItem[]> {
    const rows = await this.inventoryRepo.getItems(playerId);
    return rows.map((row) => ({
      itemTemplateId: row.item_template_id,
      quantity: row.quantity,
    }));
  }

  /**
   * 获取玩家某物品的数量
   */
  async getItemQuantity(playerId: string, itemId: string): Promise<number> {
    return await this.inventoryRepo.getItemQuantity(playerId, itemId);
  }

  /**
   * 检查玩家是否拥有足够数量的某物品
   */
  async hasEnough(playerId: string, itemId: string, quantity: number): Promise<boolean> {
    const current = await this.getItemQuantity(playerId, itemId);
    return current >= quantity;
  }
}
