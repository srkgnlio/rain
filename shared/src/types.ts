// ============================================================
// 核心类型（Core Types）
// ============================================================

/** 侵蚀档位 */
export type ErosionTier = 'safe' | 'danger' | 'entangled' | 'soul_shatter';

/** 角色稀有度 */
export type Rarity = 'R' | 'SR' | 'SSR' | 'UR';

/** 突破阶段 */
export type BreakthroughStage = 'fanqu' | 'tongan' | 'immortal';

/** 角色属性 */
export interface CharacterStats {
  hp: number;
  atk: number;
  def: number;
}

/** 玩家数据 */
export interface PlayerData {
  id: string;
  erosion: number;
  maxErosion: number;
  lingCoins: number;
  yiGan: number;
  currentChapter: number;
  currentStage: number;
  highestChapter: number;
  lastClaimTs: number;
}

/** 玩家角色 */
export interface PlayerCharacter {
  id: string;
  playerId: string;
  characterTemplateId: string;
  level: number;
  breakthroughStage: BreakthroughStage;
  isFirstBreakthrough: boolean;
}

/** 背包物品 */
export interface InventoryItem {
  itemTemplateId: string;
  quantity: number;
}

/** 建筑数据 */
export interface PlayerBuilding {
  buildingId: string;
  level: number;
}

/** 建筑效果（联合类型） */
export type BuildingEffect =
  | { type: 'control_room'; erosionRecoveryPerMin: number }
  | { type: 'warehouse'; afkBufferHours: number }
  | { type: 'training_room'; idleExpPerHour: number }
  | { type: 'alchemy_lab'; recipesUnlocked: string[] }
  | { type: 'research_lab'; enhanceMaxLevel: number };

/** 统一错误响应 */
export interface ErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

// ============================================================
// API 响应类型（API Response Types）
// ============================================================

/** 挂机领取结果 */
export interface IdleResult {
  lingCoins: number;
  yiGan: number;
  elapsedSeconds: number;
  cappedAtBuffer: boolean;
}

/** 关卡挑战结果 */
export interface ChallengeResult {
  success: boolean;
  newStage?: number;
  newChapter?: number;
  rewards?: Record<string, number>;
  erosionAdded: number;
}

/** 抽卡结果 */
export interface PullResult {
  characterId: string;
  rarity: Rarity;
  isNew: boolean;
  tokenAwarded?: string;
}

/** 图鉴条目 */
export interface CodexEntry {
  entryType: 'character' | 'anomaly';
  entryId: string;
  unlockedAt?: number;
}

/** 图鉴进度 */
export interface CodexProgress {
  unlocked: number;
  total: number;
  entries: CodexEntry[];
}

/** 卡池信息 */
export interface PoolInfo {
  poolId: string;
  name: string;
  type: string;
  costItem: string;
  costAmount: number;
}

// ============================================================
// 认证类型（Auth Types）
// ============================================================

/** 认证响应 */
export interface AuthResponse {
  token: string;
  playerId: string;
}

/** 登录请求 */
export interface LoginRequest {
  username: string;
  password: string;
}

/** 注册请求 */
export interface RegisterRequest {
  username: string;
  password: string;
}

// ============================================================
// API 请求/响应类型（API Request/Response Types）
// ============================================================

/** 角色升级请求 */
export interface LevelUpRequest {
  characterId: string;
}

/** 角色升级响应 */
export interface LevelUpResponse {
  newLevel: number;
}

/** 角色突破请求 */
export interface BreakthroughRequest {
  characterId: string;
}

/** 角色突破响应 */
export interface BreakthroughResponse {
  newStage: BreakthroughStage;
}

/** 建筑升级请求 */
export interface BuildingUpgradeRequest {
  buildingId: string;
}

/** 建筑升级响应 */
export interface BuildingUpgradeResponse {
  newLevel: number;
}

/** 抽卡请求 */
export interface GachaPullRequest {
  poolId: string;
}
