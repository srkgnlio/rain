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
  type ErosionTiersConfig,
  type CharactersConfig,
  type ChaptersConfig,
  type BuildingsConfig,
  type ItemsConfig,
  type GachaConfig,
  type CharacterProgressionConfig,
  type StartupRewardsConfig,
  type CombatConfig,
  type ErosionRecoveryConfig,
} from './schemas/configSchemas.js';

import erosionTiersData from './data/config_erosion_tiers.json';
import charactersData from './data/config_characters.json';
import chaptersData from './data/config_chapters.json';
import buildingsData from './data/config_buildings.json';
import itemsData from './data/config_items.json';
import gachaData from './data/config_gacha.json';
import characterProgressionData from './data/config_character_progression.json';
import startupRewardsData from './data/config_startup_rewards.json';
import combatData from './data/config_combat.json';
import erosionRecoveryData from './data/config_erosion_recovery.json';

type CharacterTemplate = CharactersConfig[string];
type ChapterConfig = ChaptersConfig[string];
type BuildingConfig = BuildingsConfig[string];
type ItemConfig = ItemsConfig[string];
type GachaPoolConfig = GachaConfig['pools'][string];

export class ConfigManager {
  private static instance: ConfigManager | null = null;

  private erosionTiers!: ErosionTiersConfig;
  private characters!: CharactersConfig;
  private chapters!: ChaptersConfig;
  private buildings!: BuildingsConfig;
  private items!: ItemsConfig;
  private gacha!: GachaConfig;
  private characterProgression!: CharacterProgressionConfig;
  private startupRewards!: StartupRewardsConfig;
  private combat!: CombatConfig;
  private erosionRecovery!: ErosionRecoveryConfig;
  private loaded = false;

  private constructor() {}

  static getInstance(): ConfigManager {
    if (!ConfigManager.instance) {
      ConfigManager.instance = new ConfigManager();
    }
    return ConfigManager.instance;
  }

  /** Reset singleton — for testing only */
  static resetInstance(): void {
    ConfigManager.instance = null;
  }

  load(): void {
    const errors: string[] = [];

    const parse = <T>(name: string, schema: { safeParse: (d: unknown) => { success: boolean; data?: T; error?: { message: string } } }, data: unknown): T => {
      const result = schema.safeParse(data);
      if (!result.success) {
        errors.push(`Config validation failed for ${name}: ${result.error!.message}`);
        return undefined as unknown as T;
      }
      return result.data as T;
    };

    this.erosionTiers = parse('config_erosion_tiers', erosionTiersSchema, erosionTiersData);
    this.characters = parse('config_characters', charactersSchema, charactersData);
    this.chapters = parse('config_chapters', chaptersSchema, chaptersData);
    this.buildings = parse('config_buildings', buildingsSchema, buildingsData);
    this.items = parse('config_items', itemsSchema, itemsData);
    this.gacha = parse('config_gacha', gachaSchema, gachaData);
    this.characterProgression = parse('config_character_progression', characterProgressionSchema, characterProgressionData);
    this.startupRewards = parse('config_startup_rewards', startupRewardsSchema, startupRewardsData);
    this.combat = parse('config_combat', combatSchema, combatData);
    this.erosionRecovery = parse('config_erosion_recovery', erosionRecoverySchema, erosionRecoveryData);

    if (errors.length > 0) {
      throw new Error(`Configuration loading failed:\n${errors.join('\n')}`);
    }

    this.loaded = true;
  }

  private ensureLoaded(): void {
    if (!this.loaded) {
      throw new Error('ConfigManager not loaded. Call load() first.');
    }
  }

  getErosionTiers(): ErosionTiersConfig {
    this.ensureLoaded();
    return this.erosionTiers;
  }

  getCharacter(charId: string): CharacterTemplate | undefined {
    this.ensureLoaded();
    return this.characters[charId];
  }

  getAllCharacters(): CharactersConfig {
    this.ensureLoaded();
    return this.characters;
  }

  getChapter(chapterId: string): ChapterConfig | undefined {
    this.ensureLoaded();
    return this.chapters[chapterId];
  }

  getBuilding(buildingId: string): BuildingConfig | undefined {
    this.ensureLoaded();
    return this.buildings[buildingId];
  }

  getItem(itemId: string): ItemConfig | undefined {
    this.ensureLoaded();
    return this.items[itemId];
  }

  getGachaPool(poolId: string): GachaPoolConfig | undefined {
    this.ensureLoaded();
    return this.gacha.pools[poolId];
  }

  getGachaConfig(): GachaConfig {
    this.ensureLoaded();
    return this.gacha;
  }

  getStartupRewards(): StartupRewardsConfig {
    this.ensureLoaded();
    return this.startupRewards;
  }

  getCombatConfig(): CombatConfig {
    this.ensureLoaded();
    return this.combat;
  }

  getCharacterProgression(): CharacterProgressionConfig {
    this.ensureLoaded();
    return this.characterProgression;
  }

  getErosionRecovery(): ErosionRecoveryConfig {
    this.ensureLoaded();
    return this.erosionRecovery;
  }
}
