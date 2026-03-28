import { z } from 'zod';

// ─── Erosion Tiers ───

const baseTierSchema = z.object({
  name: z.string(),
  min_percent: z.number().int().min(0).max(100),
  max_percent: z.number().int().min(0).max(100),
  can_fight: z.boolean(),
  can_proceed: z.boolean(),
  pause_afk: z.boolean(),
});

const safeTierSchema = baseTierSchema.extend({
  debuff_multiplier: z.number(),
});

const dangerTierSchema = baseTierSchema.extend({
  debuff_multiplier: z.number(),
});

const entangledTierSchema = baseTierSchema.extend({
  debuff_multiplier_min: z.number(),
  debuff_multiplier_max: z.number(),
});

const soulShatterTierSchema = baseTierSchema;

export const erosionTiersSchema = z.object({
  safe: safeTierSchema,
  danger: dangerTierSchema,
  entangled: entangledTierSchema,
  soul_shatter: soulShatterTierSchema,
});

export type ErosionTiersConfig = z.infer<typeof erosionTiersSchema>;

// ─── Characters ───

const characterTemplateSchema = z.object({
  name: z.string(),
  rarity: z.enum(['R', 'SR', 'SSR', 'UR']),
  type: z.string(),
  base_hp: z.number(),
  base_atk: z.number(),
  base_def: z.number(),
  growth_hp: z.number(),
  growth_atk: z.number(),
  growth_def: z.number(),
  description: z.string(),
});

export const charactersSchema = z.record(z.string(), characterTemplateSchema);

export type CharactersConfig = z.infer<typeof charactersSchema>;

// ─── Chapters ───

const stageRewardsSchema = z.record(z.string(), z.number());

const stageSchema = z.object({
  difficulty: z.number(),
  base_success_rate: z.number(),
  rewards: stageRewardsSchema,
  unlocks_next_chapter: z.string().optional(),
});

const chapterSchema = z.object({
  name: z.string(),
  chapter_coefficient: z.number(),
  base_ling_coins_per_sec: z.number(),
  base_yi_gan_per_sec: z.number(),
  stages: z.record(z.string(), stageSchema),
});

export const chaptersSchema = z.record(z.string(), chapterSchema);

export type ChaptersConfig = z.infer<typeof chaptersSchema>;

// ─── Buildings ───

const upgradeCostSchema = z.object({
  ling_coins: z.number(),
});

const buildingLevelSchema = z.object({
  upgrade_cost: upgradeCostSchema,
}).passthrough();
// passthrough allows building-specific fields like erosion_recovery_per_min, afk_buffer_hours, etc.

const buildingSchema = z.object({
  name: z.string(),
  max_level: z.number().int(),
  levels: z.record(z.string(), buildingLevelSchema),
});

export const buildingsSchema = z.record(z.string(), buildingSchema);

export type BuildingsConfig = z.infer<typeof buildingsSchema>;

// ─── Items ───

const itemTemplateSchema = z.object({
  name: z.string(),
  category: z.string(),
  stackable: z.boolean(),
});

export const itemsSchema = z.record(z.string(), itemTemplateSchema);

export type ItemsConfig = z.infer<typeof itemsSchema>;

// ─── Gacha ───

const rarityWeightsSchema = z.object({
  R: z.number(),
  SR: z.number(),
  SSR: z.number(),
  UR: z.number(),
});

const basePoolSchema = z.object({
  name: z.string(),
  type: z.string(),
  cost_item: z.string(),
  cost_amount: z.number().int().positive(),
  available_characters: z.array(z.string()),
});

const permanentPoolSchema = basePoolSchema;

const limitedPullsPoolSchema = basePoolSchema.extend({
  max_pulls: z.number().int().positive(),
  pity_at: z.number().int().positive(),
  pity_min_rarity: z.enum(['R', 'SR', 'SSR', 'UR']),
});

const gachaPoolSchema = z.union([limitedPullsPoolSchema, permanentPoolSchema]);

export const gachaSchema = z.object({
  rarity_weights: rarityWeightsSchema,
  pools: z.record(z.string(), gachaPoolSchema),
});

export type GachaConfig = z.infer<typeof gachaSchema>;

// ─── Character Progression ───

const levelUpCostSchema = z.object({
  yi_gan_base: z.number(),
  yi_gan_per_level: z.number(),
  ling_coin_base: z.number(),
  ling_coin_per_level: z.number(),
});

const breakthroughCostSchema = z.object({
  required_level: z.number().int().positive(),
  cost: z.record(z.string(), z.number()),
});

const levelCapsSchema = z.object({
  fanqu: z.number().int().positive(),
  tongan: z.number().int().positive(),
  immortal: z.number().int().positive(),
});

export const characterProgressionSchema = z.object({
  level_up_costs: z.record(z.enum(['R', 'SR', 'SSR', 'UR']), levelUpCostSchema),
  breakthrough_costs: z.object({
    to_tongan: breakthroughCostSchema,
    to_immortal: breakthroughCostSchema,
  }),
  level_caps: levelCapsSchema,
});

export type CharacterProgressionConfig = z.infer<typeof characterProgressionSchema>;

// ─── Startup Rewards ───

const initialItemSchema = z.object({
  item_id: z.string(),
  quantity: z.number().int().nonnegative(),
});

export const startupRewardsSchema = z.object({
  initial_erosion: z.number().int().nonnegative(),
  initial_max_erosion: z.number().int().positive(),
  initial_ling_coins: z.number().int().nonnegative(),
  initial_yi_gan: z.number().int().nonnegative(),
  initial_chapter: z.number().int().positive(),
  initial_stage: z.number().int().positive(),
  initial_character: z.string(),
  initial_items: z.array(initialItemSchema),
  initial_building_levels: z.record(z.string(), z.number().int().positive()),
});

export type StartupRewardsConfig = z.infer<typeof startupRewardsSchema>;

// ─── Combat ───

const rarityCoefficientSchema = z.object({
  R: z.number(),
  SR: z.number(),
  SSR: z.number(),
  UR: z.number(),
});

export const combatSchema = z.object({
  base_success_rate: z.number(),
  max_success_rate: z.number(),
  min_success_rate: z.number(),
  attribute_difficulty_divisor: z.number().int().positive(),
  erosion_per_challenge: z.number().int().nonnegative(),
  rarity_coefficient: rarityCoefficientSchema,
});

export type CombatConfig = z.infer<typeof combatSchema>;

// ─── Erosion Recovery ───

export const erosionRecoverySchema = z.object({
  base_recovery_per_min: z.number().positive(),
  new_character_max_erosion_bonus: z.number().int().nonnegative(),
  first_breakthrough_max_erosion_bonus: z.number().int().nonnegative(),
});

export type ErosionRecoveryConfig = z.infer<typeof erosionRecoverySchema>;
