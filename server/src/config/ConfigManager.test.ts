import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ConfigManager } from './ConfigManager.js';

describe('ConfigManager', () => {
  beforeEach(() => {
    ConfigManager.resetInstance();
  });

  describe('singleton', () => {
    it('returns the same instance', () => {
      const a = ConfigManager.getInstance();
      const b = ConfigManager.getInstance();
      expect(a).toBe(b);
    });

    it('returns a fresh instance after reset', () => {
      const a = ConfigManager.getInstance();
      ConfigManager.resetInstance();
      const b = ConfigManager.getInstance();
      expect(a).not.toBe(b);
    });
  });

  describe('load()', () => {
    it('succeeds with valid config files', () => {
      const mgr = ConfigManager.getInstance();
      expect(() => mgr.load()).not.toThrow();
    });
  });

  describe('getters throw before load', () => {
    it('throws if getErosionTiers called before load', () => {
      const mgr = ConfigManager.getInstance();
      expect(() => mgr.getErosionTiers()).toThrow('ConfigManager not loaded');
    });
  });

  describe('getters after load', () => {
    let mgr: ConfigManager;

    beforeAll(() => {
      ConfigManager.resetInstance();
      mgr = ConfigManager.getInstance();
      mgr.load();
    });

    it('getErosionTiers returns tiers with expected keys', () => {
      const tiers = mgr.getErosionTiers();
      expect(tiers).toHaveProperty('safe');
      expect(tiers).toHaveProperty('danger');
      expect(tiers).toHaveProperty('entangled');
      expect(tiers).toHaveProperty('soul_shatter');
    });

    it('getCharacter returns a known character', () => {
      const char = mgr.getCharacter('char_1001');
      expect(char).toBeDefined();
      expect(char!.rarity).toBe('SR');
    });

    it('getCharacter returns undefined for non-existent ID', () => {
      expect(mgr.getCharacter('char_9999')).toBeUndefined();
    });

    it('getAllCharacters returns all characters', () => {
      const all = mgr.getAllCharacters();
      expect(Object.keys(all).length).toBeGreaterThan(0);
      expect(all).toHaveProperty('char_1001');
    });

    it('getChapter returns a known chapter', () => {
      const ch = mgr.getChapter('chapter_1');
      expect(ch).toBeDefined();
      expect(ch!.name).toBeDefined();
    });

    it('getChapter returns undefined for non-existent ID', () => {
      expect(mgr.getChapter('chapter_999')).toBeUndefined();
    });

    it('getBuilding returns a known building', () => {
      const b = mgr.getBuilding('control_room');
      expect(b).toBeDefined();
      expect(b!.name).toBe('主控室');
    });

    it('getBuilding returns undefined for non-existent ID', () => {
      expect(mgr.getBuilding('nonexistent')).toBeUndefined();
    });

    it('getItem returns a known item', () => {
      const item = mgr.getItem('item_ling_coin');
      expect(item).toBeDefined();
      expect(item!.name).toBe('灵币');
    });

    it('getItem returns undefined for non-existent ID', () => {
      expect(mgr.getItem('item_nonexistent')).toBeUndefined();
    });

    it('getGachaPool returns a known pool', () => {
      const pool = mgr.getGachaPool('standard');
      expect(pool).toBeDefined();
      expect(pool!.name).toBe('标准卡池');
    });

    it('getGachaPool returns undefined for non-existent ID', () => {
      expect(mgr.getGachaPool('nonexistent')).toBeUndefined();
    });

    it('getGachaConfig returns full gacha config', () => {
      const gacha = mgr.getGachaConfig();
      expect(gacha.rarity_weights).toBeDefined();
      expect(gacha.pools).toBeDefined();
    });

    it('getStartupRewards returns startup config', () => {
      const rewards = mgr.getStartupRewards();
      expect(rewards.initial_erosion).toBe(0);
      expect(rewards.initial_max_erosion).toBe(100);
      expect(rewards.initial_character).toBe('char_1001');
    });

    it('getCombatConfig returns combat config', () => {
      const combat = mgr.getCombatConfig();
      expect(combat.max_success_rate).toBe(0.95);
      expect(combat.erosion_per_challenge).toBe(1);
    });

    it('getCharacterProgression returns progression config', () => {
      const prog = mgr.getCharacterProgression();
      expect(prog.level_caps).toBeDefined();
      expect(prog.level_caps.fanqu).toBe(40);
      expect(prog.level_caps.tongan).toBe(60);
      expect(prog.level_caps.immortal).toBe(100);
    });

    it('getErosionRecovery returns recovery config', () => {
      const recovery = mgr.getErosionRecovery();
      expect(recovery.base_recovery_per_min).toBe(1.0);
      expect(recovery.new_character_max_erosion_bonus).toBe(5);
    });
  });
});
