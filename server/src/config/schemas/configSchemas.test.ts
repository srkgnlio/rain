import { describe, it, expect } from 'vitest';
import {
  erosionTiersSchema,
  charactersSchema,
  chaptersSchema,
  buildingsSchema,
  itemsSchema,
  gachaSchema,
  characterProgressionSchema,
  startupRewardsSchema,
  combatSchema,
  erosionRecoverySchema,
} from './configSchemas.js';

import erosionTiersData from '../data/config_erosion_tiers.json';
import charactersData from '../data/config_characters.json';
import chaptersData from '../data/config_chapters.json';
import buildingsData from '../data/config_buildings.json';
import itemsData from '../data/config_items.json';
import gachaData from '../data/config_gacha.json';
import characterProgressionData from '../data/config_character_progression.json';
import startupRewardsData from '../data/config_startup_rewards.json';
import combatData from '../data/config_combat.json';
import erosionRecoveryData from '../data/config_erosion_recovery.json';

describe('Config Zod Schema Validation', () => {
  it('validates config_erosion_tiers.json', () => {
    const result = erosionTiersSchema.safeParse(erosionTiersData);
    expect(result.success).toBe(true);
  });

  it('validates config_characters.json', () => {
    const result = charactersSchema.safeParse(charactersData);
    expect(result.success).toBe(true);
  });

  it('validates config_chapters.json', () => {
    const result = chaptersSchema.safeParse(chaptersData);
    expect(result.success).toBe(true);
  });

  it('validates config_buildings.json', () => {
    const result = buildingsSchema.safeParse(buildingsData);
    expect(result.success).toBe(true);
  });

  it('validates config_items.json', () => {
    const result = itemsSchema.safeParse(itemsData);
    expect(result.success).toBe(true);
  });

  it('validates config_gacha.json', () => {
    const result = gachaSchema.safeParse(gachaData);
    expect(result.success).toBe(true);
  });

  it('validates config_character_progression.json', () => {
    const result = characterProgressionSchema.safeParse(characterProgressionData);
    expect(result.success).toBe(true);
  });

  it('validates config_startup_rewards.json', () => {
    const result = startupRewardsSchema.safeParse(startupRewardsData);
    expect(result.success).toBe(true);
  });

  it('validates config_combat.json', () => {
    const result = combatSchema.safeParse(combatData);
    expect(result.success).toBe(true);
  });

  it('validates config_erosion_recovery.json', () => {
    const result = erosionRecoverySchema.safeParse(erosionRecoveryData);
    expect(result.success).toBe(true);
  });

  it('rejects invalid erosion tiers data', () => {
    const invalid = { safe: { name: 123 } };
    const result = erosionTiersSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('rejects invalid characters data', () => {
    const invalid = { char_1001: { name: 'test' } };
    const result = charactersSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });
});
