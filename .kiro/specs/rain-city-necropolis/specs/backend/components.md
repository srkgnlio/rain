# 后端组件与接口

## 1. 认证系统（AuthService）

```typescript
interface AuthService {
  register(username: string, password: string): Promise<{ token: string; playerId: string }>;
  login(username: string, password: string): Promise<{ token: string; playerId: string }>;
  verifyToken(token: string): { playerId: string };
}
```

- 密码使用 bcrypt（cost factor = 10）哈希存储
- JWT 令牌包含 `playerId`，有效期 7 天
- 注册成功后自动调用 `PlayerService.initializeNewPlayer()` 初始化玩家数据

## 2. 侵蚀值管理器（ErosionManager）

```typescript
type ErosionTier = 'safe' | 'danger' | 'entangled' | 'soul_shatter';

interface ErosionManager {
  getTier(currentErosion: number, maxErosion: number): ErosionTier;
  getDebuffMultiplier(currentErosion: number, maxErosion: number): number;
  canFight(currentErosion: number, maxErosion: number): boolean;
  canProceed(currentErosion: number, maxErosion: number): boolean;
  isAfkPaused(currentErosion: number, maxErosion: number): boolean;
  addErosion(playerId: string, amount: number): Promise<void>;
  recoverErosion(playerId: string, minutes: number, controlRoomLevel: number): Promise<void>;
  increaseMaxErosion(playerId: string, amount: number): Promise<void>;
}
```

设计决策：
- 侵蚀值判定为纯函数（`getTier`, `getDebuffMultiplier`），不依赖数据库，便于测试
- 缠身档位的渐进式减益使用线性插值：`multiplier = max_mult - (max_mult - min_mult) * (percent - 70) / 19`
- 侵蚀值回复在领取挂机收益时一并计算，而非实时 tick

## 3. 挂机引擎（IdleEngine）

```typescript
interface IdleResult {
  lingCoins: number;
  yiGan: number;
  elapsedSeconds: number;
  cappedAtBuffer: boolean;
}

interface IdleEngine {
  calculateIdleRewards(
    lastClaimTimestamp: number,
    currentTimestamp: number,
    chapterCoefficient: number,
    baseBonuses: BaseBonuses,
    bufferLimitHours: number,
    isAfkPaused: boolean
  ): IdleResult;
  claimRewards(playerId: string): Promise<IdleResult>;
}
```

设计决策：
- `calculateIdleRewards` 为纯函数，接收所有参数直接计算，便于测试
- 离线收益在玩家上线/领取时一次性结算，不使用后台定时任务
- 缓冲区上限由仓库等级决定，超出部分不计入

## 4. 推图引擎（StageEngine）

```typescript
interface ChallengeResult {
  success: boolean;
  newStage?: number;
  newChapter?: number;
  rewards?: Record<string, number>;
  erosionAdded: number;
}

interface StageEngine {
  calculateSuccessRate(
    playerTotalStats: number,
    stageDifficulty: number,
    baseSuccessRate: number
  ): number;
  challenge(playerId: string, rng?: () => number): Promise<ChallengeResult>;
}
```

设计决策：
- 成功率计算为纯函数：`min(0.95, max(0, baseRate + (stats - difficulty) / 100))`
- `rng` 参数可注入，便于测试时使用确定性随机数
- 每次挑战固定增加 1 点侵蚀值

## 5. 招募系统（GachaService）

```typescript
interface PullResult {
  characterId: string;
  rarity: 'R' | 'SR' | 'SSR' | 'UR';
  isNew: boolean;
  tokenAwarded?: string;
}

interface GachaService {
  pull(playerId: string, poolId: string, rng?: () => number): Promise<PullResult>;
  getAvailablePools(playerId: string): Promise<PoolInfo[]>;
}
```

设计决策：
- 概率权重归一化：总权重 = 60+30+8+2 = 100，直接作为百分比
- 新手卡池保底：记录玩家在新手池的抽卡次数，第20抽若未出SSR+则强制提升
- 重复角色自动转化为对应稀有度信物
- `rng` 参数可注入，便于测试

## 6. 基建管理器（BaseManager）

```typescript
interface BaseManager {
  upgradeBuilding(playerId: string, buildingId: string): Promise<void>;
  getBuildingLevel(playerId: string, buildingId: string): Promise<number>;
  getBuildingEffect(buildingId: string, level: number): BuildingEffect;
}
```

## 7. 角色管理器（CharacterManager）

```typescript
interface CharacterManager {
  levelUp(playerId: string, characterId: string): Promise<void>;
  breakthrough(playerId: string, characterId: string): Promise<void>;
  getCharacterStats(characterId: string, level: number, rarity: string): CharacterStats;
  getEffectiveStats(characterId: string, level: number, rarity: string, debuffMultiplier: number): CharacterStats;
}
```

设计决策：
- 属性计算公式：`stat = base_stat + level * growth_rate`
- 有效属性 = 基础属性 × 侵蚀减益系数
- 突破至通感时触发事件通知 ErosionManager 提升侵蚀上限

## 8. 背包系统（InventoryService）

```typescript
interface InventoryService {
  addItem(playerId: string, itemId: string, quantity: number): Promise<void>;
  removeItem(playerId: string, itemId: string, quantity: number): Promise<void>;
  getItems(playerId: string): Promise<InventoryItem[]>;
  getItemQuantity(playerId: string, itemId: string): Promise<number>;
  hasEnough(playerId: string, itemId: string, quantity: number): Promise<boolean>;
}
```

## 9. 图鉴系统（CodexService）

```typescript
interface CodexService {
  unlockCharacter(playerId: string, characterId: string): Promise<void>;
  unlockAnomaly(playerId: string, anomalyId: string): Promise<void>;
  getProgress(playerId: string): Promise<{ characters: CodexProgress; anomalies: CodexProgress }>;
}

interface CodexProgress {
  unlocked: number;
  total: number;
  entries: CodexEntry[];
}
```

## 10. 配置管理器（ConfigManager）

```typescript
interface ConfigManager {
  load(): void; // 启动时加载并验证所有配置
  getErosionTiers(): ErosionTierConfig;
  getCharacter(charId: string): CharacterConfig;
  getChapter(chapterId: string): ChapterConfig;
  getBuilding(buildingId: string): BuildingConfig;
  getItem(itemId: string): ItemConfig;
  getGachaPool(poolId: string): GachaPoolConfig;
  getStartupRewards(): StartupRewardsConfig;
  getCombatConfig(): CombatConfig;
  getCharacterProgression(): CharacterProgressionConfig;
}
```

设计决策：
- 启动时一次性加载所有 JSON 配置到内存
- 使用 Zod schema 验证每个配置文件的结构和数据类型
- 验证失败时抛出错误并阻止服务启动
- 配置数据在运行时只读，不支持热更新（MVP 阶段）
