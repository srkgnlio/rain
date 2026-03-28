# 前端组件

## 11. API 通信层（apiClient）

```typescript
// 基于 Axios 的统一 HTTP 客户端
interface ApiClient {
  auth: {
    register(username: string, password: string): Promise<{ token: string; playerId: string }>;
    login(username: string, password: string): Promise<{ token: string; playerId: string }>;
  };
  player: {
    getProfile(): Promise<PlayerData>;
  };
  idle: {
    claim(): Promise<IdleResult>;
  };
  combat: {
    challenge(): Promise<ChallengeResult>;
  };
  gacha: {
    pull(poolId: string): Promise<PullResult>;
    getPools(): Promise<PoolInfo[]>;
  };
  character: {
    levelUp(characterId: string): Promise<{ newLevel: number }>;
    breakthrough(characterId: string): Promise<{ newStage: string }>;
  };
  building: {
    upgrade(buildingId: string): Promise<{ newLevel: number }>;
  };
  inventory: {
    getItems(): Promise<InventoryItem[]>;
  };
  codex: {
    getProgress(): Promise<{ characters: CodexProgress; anomalies: CodexProgress }>;
  };
}
```

设计决策：
- Axios 请求拦截器自动附加 `Authorization: Bearer <token>` 头部
- 响应拦截器统一处理 401（跳转登录）、400（显示错误提示）、500（通用错误提示）
- 所有 API 方法返回 Promise，组件通过 async/await 调用

## 12. 状态管理（Zustand Stores）

```typescript
// 认证状态
interface AuthStore {
  token: string | null;
  playerId: string | null;
  isAuthenticated: boolean;
  login(username: string, password: string): Promise<void>;
  register(username: string, password: string): Promise<void>;
  logout(): void;
}

// 玩家核心状态
interface PlayerStore {
  playerData: PlayerData | null;
  erosionTier: ErosionTier;
  erosionPercent: number;
  fetchProfile(): Promise<void>;
  updateAfterAction(partial: Partial<PlayerData>): void;
}

// 挂机状态
interface IdleStore {
  idleRewards: IdleResult | null;
  estimatedRewards: { lingCoins: number; yiGan: number };
  claimRewards(): Promise<IdleResult>;
  startEstimation(): void;
  stopEstimation(): void;
}

// 角色状态
interface CharacterStore {
  characters: PlayerCharacter[];
  fetchCharacters(): Promise<void>;
  levelUp(characterId: string): Promise<void>;
  breakthrough(characterId: string): Promise<void>;
}

// 背包状态
interface InventoryStore {
  items: InventoryItem[];
  fetchItems(): Promise<void>;
  getItemsByCategory(category: string): InventoryItem[];
}
```

设计决策：
- 每个游戏子系统对应一个独立的 Store，职责清晰
- Store 内部调用 apiClient 发起请求，组件只需调用 Store 方法
- 挂机收益使用前端定时器（setInterval）估算实时显示值，领取时以服务端计算为准
- 侵蚀档位和百分比作为派生状态，从 playerData 自动计算
