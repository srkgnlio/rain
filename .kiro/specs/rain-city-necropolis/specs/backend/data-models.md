# 数据模型（Data Models）

## 数据库表结构

```mermaid
erDiagram
    users {
        TEXT id PK "UUID"
        TEXT username UK "唯一用户名"
        TEXT password_hash "bcrypt 哈希"
        INTEGER created_at "Unix 时间戳"
    }

    players {
        TEXT id PK "同 users.id"
        INTEGER erosion "当前侵蚀值"
        INTEGER max_erosion "侵蚀上限"
        INTEGER ling_coins "灵币"
        INTEGER yi_gan "异感"
        INTEGER current_chapter "当前章节"
        INTEGER current_stage "当前关卡"
        INTEGER highest_chapter "最高通关章节"
        INTEGER last_claim_ts "上次领取时间戳"
        INTEGER created_at "创建时间"
        INTEGER updated_at "更新时间"
    }

    player_characters {
        TEXT id PK "UUID"
        TEXT player_id FK "关联 players"
        TEXT character_template_id "角色模板ID"
        INTEGER level "当前等级"
        TEXT breakthrough_stage "凡躯/通感/不朽"
        INTEGER is_first_breakthrough "是否已首次突破"
        INTEGER created_at "首次获得时间"
    }

    player_inventory {
        TEXT id PK "UUID"
        TEXT player_id FK "关联 players"
        TEXT item_template_id "物品模板ID"
        INTEGER quantity "数量"
    }

    player_buildings {
        TEXT id PK "UUID"
        TEXT player_id FK "关联 players"
        TEXT building_id "建筑ID"
        INTEGER level "当前等级"
    }

    player_codex {
        TEXT id PK "UUID"
        TEXT player_id FK "关联 players"
        TEXT entry_type "character/anomaly"
        TEXT entry_id "条目ID"
        INTEGER unlocked_at "解锁时间"
    }

    gacha_logs {
        TEXT id PK "UUID"
        TEXT player_id FK "关联 players"
        TEXT pool_id "卡池ID"
        TEXT result_character_id "抽卡结果"
        TEXT result_rarity "稀有度"
        INTEGER is_new "是否新角色"
        INTEGER created_at "时间戳"
    }

    resource_logs {
        TEXT id PK "UUID"
        TEXT player_id FK "关联 players"
        TEXT resource_type "资源类型"
        INTEGER amount "变动数量"
        TEXT reason "变动原因"
        INTEGER created_at "时间戳"
    }

    newbie_pool_tracker {
        TEXT player_id PK FK "关联 players"
        INTEGER pull_count "已抽次数"
        INTEGER got_ssr_or_above "是否已出SSR+"
    }

    users ||--|| players : "1:1"
    players ||--o{ player_characters : "拥有"
    players ||--o{ player_inventory : "拥有"
    players ||--o{ player_buildings : "拥有"
    players ||--o{ player_codex : "拥有"
    players ||--o{ gacha_logs : "记录"
    players ||--o{ resource_logs : "记录"
    players ||--|| newbie_pool_tracker : "1:1"
```

## 核心 TypeScript 类型（前后端共享）

```typescript
// 侵蚀档位
type ErosionTier = 'safe' | 'danger' | 'entangled' | 'soul_shatter';

// 角色稀有度
type Rarity = 'R' | 'SR' | 'SSR' | 'UR';

// 突破阶段
type BreakthroughStage = 'fanqu' | 'tongan' | 'immortal';

// 角色属性
interface CharacterStats {
  hp: number;
  atk: number;
  def: number;
}

// 玩家数据
interface PlayerData {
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

// 玩家角色
interface PlayerCharacter {
  id: string;
  playerId: string;
  characterTemplateId: string;
  level: number;
  breakthroughStage: BreakthroughStage;
  isFirstBreakthrough: boolean;
}

// 背包物品
interface InventoryItem {
  itemTemplateId: string;
  quantity: number;
}

// 建筑数据
interface PlayerBuilding {
  buildingId: string;
  level: number;
}

// 建筑效果（联合类型，不同建筑有不同效果字段）
type BuildingEffect =
  | { type: 'control_room'; erosionRecoveryPerMin: number }
  | { type: 'warehouse'; afkBufferHours: number }
  | { type: 'training_room'; idleExpPerHour: number }
  | { type: 'alchemy_lab'; recipesUnlocked: string[] }
  | { type: 'research_lab'; enhanceMaxLevel: number };
```

## API 接口定义

| 方法 | 路径 | 请求体 | 响应 | 说明 |
|------|------|--------|------|------|
| POST | `/api/auth/register` | `{ username, password }` | `{ token, playerId }` | 注册 |
| POST | `/api/auth/login` | `{ username, password }` | `{ token, playerId }` | 登录 |
| POST | `/api/idle/claim` | — | `{ lingCoins, yiGan, elapsed }` | 领取挂机收益 |
| POST | `/api/combat/stage` | — | `{ success, rewards, newStage }` | 挑战关卡 |
| POST | `/api/gacha/pull` | `{ poolId }` | `{ characterId, rarity, isNew }` | 抽卡 |
| POST | `/api/character/level_up` | `{ characterId }` | `{ newLevel }` | 角色升级 |
| POST | `/api/character/breakthrough` | `{ characterId }` | `{ newStage }` | 角色突破 |
| POST | `/api/building/upgrade` | `{ buildingId }` | `{ newLevel }` | 建筑升级 |
| GET | `/api/player/profile` | — | `{ playerData }` | 获取玩家数据 |
| GET | `/api/player/characters` | — | `{ characters[] }` | 获取角色列表 |
| GET | `/api/inventory` | — | `{ items[] }` | 获取背包 |
| GET | `/api/codex` | — | `{ characters, anomalies }` | 获取图鉴 |
| GET | `/api/gacha/pools` | — | `{ pools[] }` | 获取可用卡池 |

所有需要认证的接口通过 `Authorization: Bearer <token>` 头部传递 JWT 令牌。
