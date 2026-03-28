import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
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

// ─── Generators ───

const rarityArb = fc.constantFrom('R' as const, 'SR' as const, 'SSR' as const, 'UR' as const);

const erosionTiersArb = fc.record({
  safe: fc.record({
    name: fc.string({ minLength: 1, maxLength: 20 }),
    min_percent: fc.integer({ min: 0, max: 49 }),
    max_percent: fc.integer({ min: 0, max: 100 }),
    debuff_multiplier: fc.double({ min: 0, max: 2, noNaN: true, noDefaultInfinity: true }),
    can_fight: fc.boolean(),
    can_proceed: fc.boolean(),
    pause_afk: fc.boolean(),
  }),
  danger: fc.record({
    name: fc.string({ minLength: 1, maxLength: 20 }),
    min_percent: fc.integer({ min: 0, max: 100 }),
    max_percent: fc.integer({ min: 0, max: 100 }),
    debuff_multiplier: fc.double({ min: 0, max: 2, noNaN: true, noDefaultInfinity: true }),
    can_fight: fc.boolean(),
    can_proceed: fc.boolean(),
    pause_afk: fc.boolean(),
  }),
  entangled: fc.record({
    name: fc.string({ minLength: 1, maxLength: 20 }),
    min_percent: fc.integer({ min: 0, max: 100 }),
    max_percent: fc.integer({ min: 0, max: 100 }),
    debuff_multiplier_min: fc.double({ min: 0, max: 2, noNaN: true, noDefaultInfinity: true }),
    debuff_multiplier_max: fc.double({ min: 0, max: 2, noNaN: true, noDefaultInfinity: true }),
    can_fight: fc.boolean(),
    can_proceed: fc.boolean(),
    pause_afk: fc.boolean(),
  }),
  soul_shatter: fc.record({
    name: fc.string({ minLength: 1, maxLength: 20 }),
    min_percent: fc.integer({ min: 0, max: 100 }),
    max_percent: fc.integer({ min: 0, max: 100 }),
    can_fight: fc.boolean(),
    can_proceed: fc.boolean(),
    pause_afk: fc.boolean(),
  }),
});

const characterArb = fc.dictionary(
  fc.string({ minLength: 1, maxLength: 20 }).filter(s => s.length > 0),
  fc.record({
    name: fc.string({ minLength: 1, maxLength: 30 }),
    rarity: rarityArb,
    type: fc.string({ minLength: 1, maxLength: 20 }),
    base_hp: fc.double({ min: 0, max: 10000, noNaN: true, noDefaultInfinity: true }),
    base_atk: fc.double({ min: 0, max: 10000, noNaN: true, noDefaultInfinity: true }),
    base_def: fc.double({ min: 0, max: 10000, noNaN: true, noDefaultInfinity: true }),
    growth_hp: fc.double({ min: 0, max: 100, noNaN: true, noDefaultInfinity: true }),
    growth_atk: fc.double({ min: 0, max: 100, noNaN: true, noDefaultInfinity: true }),
    growth_def: fc.double({ min: 0, max: 100, noNaN: true, noDefaultInfinity: true }),
    description: fc.string({ minLength: 0, maxLength: 100 }),
  }),
  { minKeys: 1, maxKeys: 5 },
);

const stageRewardsArb = fc.dictionary(
  fc.string({ minLength: 1, maxLength: 15 }),
  fc.double({ min: 0, max: 10000, noNaN: true, noDefaultInfinity: true }),
  { minKeys: 1, maxKeys: 3 },
);

const stageArb = fc.record({
  difficulty: fc.double({ min: 0, max: 10000, noNaN: true, noDefaultInfinity: true }),
  base_success_rate: fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
  rewards: stageRewardsArb,
});

const chapterArb = fc.record({
  name: fc.string({ minLength: 1, maxLength: 30 }),
  chapter_coefficient: fc.double({ min: 0, max: 10, noNaN: true, noDefaultInfinity: true }),
  base_ling_coins_per_sec: fc.double({ min: 0, max: 1000, noNaN: true, noDefaultInfinity: true }),
  base_yi_gan_per_sec: fc.double({ min: 0, max: 1000, noNaN: true, noDefaultInfinity: true }),
  stages: fc.dictionary(
    fc.string({ minLength: 1, maxLength: 10 }),
    stageArb,
    { minKeys: 1, maxKeys: 3 },
  ),
});

const chaptersArb = fc.dictionary(
  fc.string({ minLength: 1, maxLength: 20 }),
  chapterArb,
  { minKeys: 1, maxKeys: 3 },
);

const buildingLevelArb = fc.record({
  upgrade_cost: fc.record({
    ling_coins: fc.double({ min: 0, max: 100000, noNaN: true, noDefaultInfinity: true }),
  }),
});

const buildingArb = fc.record({
  name: fc.string({ minLength: 1, maxLength: 20 }),
  max_level: fc.integer({ min: 1, max: 100 }),
  levels: fc.dictionary(
    fc.stringOf(fc.constantFrom('1', '2', '3', '4', '5', '6', '7', '8', '9', '0'), { minLength: 1, maxLength: 2 }),
    buildingLevelArb,
    { minKeys: 1, maxKeys: 3 },
  ),
});

const buildingsArb = fc.dictionary(
  fc.string({ minLength: 1, maxLength: 20 }),
  buildingArb,
  { minKeys: 1, maxKeys: 5 },
);

const itemArb = fc.record({
  name: fc.string({ minLength: 1, maxLength: 30 }),
  category: fc.string({ minLength: 1, maxLength: 20 }),
  stackable: fc.boolean(),
});

const itemsArb = fc.dictionary(
  fc.string({ minLength: 1, maxLength: 20 }),
  itemArb,
  { minKeys: 1, maxKeys: 5 },
);

const gachaArb = fc.record({
  rarity_weights: fc.record({
    R: fc.double({ min: 0, max: 100, noNaN: true, noDefaultInfinity: true }),
    SR: fc.double({ min: 0, max: 100, noNaN: true, noDefaultInfinity: true }),
    SSR: fc.double({ min: 0, max: 100, noNaN: true, noDefaultInfinity: true }),
    UR: fc.double({ min: 0, max: 100, noNaN: true, noDefaultInfinity: true }),
  }),
  pools: fc.dictionary(
    fc.string({ minLength: 1, maxLength: 15 }),
    fc.record({
      name: fc.string({ minLength: 1, maxLength: 20 }),
      type: fc.string({ minLength: 1, maxLength: 20 }),
      cost_item: fc.string({ minLength: 1, maxLength: 30 }),
      cost_amount: fc.integer({ min: 1, max: 100 }),
      available_characters: fc.array(fc.string({ minLength: 1, maxLength: 20 }), { minLength: 1, maxLength: 5 }),
    }),
    { minKeys: 1, maxKeys: 3 },
  ),
});

const characterProgressionArb = fc.record({
  level_up_costs: fc.record({
    R: fc.record({ yi_gan_base: fc.nat(), yi_gan_per_level: fc.nat(), ling_coin_base: fc.nat(), ling_coin_per_level: fc.nat() }),
    SR: fc.record({ yi_gan_base: fc.nat(), yi_gan_per_level: fc.nat(), ling_coin_base: fc.nat(), ling_coin_per_level: fc.nat() }),
    SSR: fc.record({ yi_gan_base: fc.nat(), yi_gan_per_level: fc.nat(), ling_coin_base: fc.nat(), ling_coin_per_level: fc.nat() }),
    UR: fc.record({ yi_gan_base: fc.nat(), yi_gan_per_level: fc.nat(), ling_coin_base: fc.nat(), ling_coin_per_level: fc.nat() }),
  }),
  breakthrough_costs: fc.record({
    to_tongan: fc.record({
      required_level: fc.integer({ min: 1, max: 100 }),
      cost: fc.dictionary(fc.string({ minLength: 1, maxLength: 20 }), fc.nat(), { minKeys: 1, maxKeys: 3 }),
    }),
    to_immortal: fc.record({
      required_level: fc.integer({ min: 1, max: 100 }),
      cost: fc.dictionary(fc.string({ minLength: 1, maxLength: 20 }), fc.nat(), { minKeys: 1, maxKeys: 3 }),
    }),
  }),
  level_caps: fc.record({
    fanqu: fc.integer({ min: 1, max: 200 }),
    tongan: fc.integer({ min: 1, max: 200 }),
    immortal: fc.integer({ min: 1, max: 200 }),
  }),
});

const startupRewardsArb = fc.record({
  initial_erosion: fc.nat({ max: 1000 }),
  initial_max_erosion: fc.integer({ min: 1, max: 1000 }),
  initial_ling_coins: fc.nat({ max: 100000 }),
  initial_yi_gan: fc.nat({ max: 100000 }),
  initial_chapter: fc.integer({ min: 1, max: 100 }),
  initial_stage: fc.integer({ min: 1, max: 100 }),
  initial_character: fc.string({ minLength: 1, maxLength: 20 }),
  initial_items: fc.array(
    fc.record({
      item_id: fc.string({ minLength: 1, maxLength: 20 }),
      quantity: fc.nat({ max: 1000 }),
    }),
    { minLength: 0, maxLength: 5 },
  ),
  initial_building_levels: fc.dictionary(
    fc.string({ minLength: 1, maxLength: 20 }),
    fc.integer({ min: 1, max: 100 }),
    { minKeys: 1, maxKeys: 5 },
  ),
});

const combatArb = fc.record({
  base_success_rate: fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
  max_success_rate: fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
  min_success_rate: fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
  attribute_difficulty_divisor: fc.integer({ min: 1, max: 10000 }),
  erosion_per_challenge: fc.nat({ max: 100 }),
  rarity_coefficient: fc.record({
    R: fc.double({ min: 0, max: 10, noNaN: true, noDefaultInfinity: true }),
    SR: fc.double({ min: 0, max: 10, noNaN: true, noDefaultInfinity: true }),
    SSR: fc.double({ min: 0, max: 10, noNaN: true, noDefaultInfinity: true }),
    UR: fc.double({ min: 0, max: 10, noNaN: true, noDefaultInfinity: true }),
  }),
});

const erosionRecoveryArb = fc.record({
  base_recovery_per_min: fc.double({ min: 0.01, max: 100, noNaN: true, noDefaultInfinity: true }),
  new_character_max_erosion_bonus: fc.nat({ max: 100 }),
  first_breakthrough_max_erosion_bonus: fc.nat({ max: 100 }),
});


// ─── Property 25: 配置数据序列化往返一致性 ───
// Feature: rain-city-necropolis, Property 25: 配置数据序列化往返一致性
// **Validates: Requirements 10.2, 10.3, 10.5**

describe('Property 25: 配置数据序列化往返一致性', () => {
  const NUM_RUNS = 100;

  /** Helper: verify round-trip for a given schema and arbitrary */
  function roundTripProperty<T>(
    label: string,
    arb: fc.Arbitrary<unknown>,
    schema: { parse: (d: unknown) => T },
  ) {
    it(`${label}: JSON round-trip produces equivalent object`, () => {
      fc.assert(
        fc.property(arb, (config) => {
          // Validate the generated config passes schema
          const parsed = schema.parse(config);
          // Serialize then deserialize
          const roundTripped = JSON.parse(JSON.stringify(parsed));
          // Re-validate through schema
          const reparsed = schema.parse(roundTripped);
          // Must be deeply equal
          expect(reparsed).toEqual(parsed);
        }),
        { numRuns: NUM_RUNS },
      );
    });
  }

  roundTripProperty('erosionTiers', erosionTiersArb, erosionTiersSchema);
  roundTripProperty('characters', characterArb, charactersSchema);
  roundTripProperty('chapters', chaptersArb, chaptersSchema);
  roundTripProperty('buildings', buildingsArb, buildingsSchema);
  roundTripProperty('items', itemsArb, itemsSchema);
  roundTripProperty('gacha', gachaArb, gachaSchema);
  roundTripProperty('characterProgression', characterProgressionArb, characterProgressionSchema);
  roundTripProperty('startupRewards', startupRewardsArb, startupRewardsSchema);
  roundTripProperty('combat', combatArb, combatSchema);
  roundTripProperty('erosionRecovery', erosionRecoveryArb, erosionRecoverySchema);

  it('invalid config data is rejected by schemas', () => {
    fc.assert(
      fc.property(fc.string(), (randomStr) => {
        // Random strings should not pass any config schema
        expect(erosionTiersSchema.safeParse(randomStr).success).toBe(false);
        expect(charactersSchema.safeParse(randomStr).success).toBe(false);
        expect(combatSchema.safeParse(randomStr).success).toBe(false);
        expect(startupRewardsSchema.safeParse(randomStr).success).toBe(false);
        expect(erosionRecoverySchema.safeParse(randomStr).success).toBe(false);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
