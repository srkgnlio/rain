# 实现计划：《雨中墓城》

## 概述

按照"基础设施 → 后端核心系统 → API 路由层 → 前端基础 → 前端页面"的顺序，增量实现整个游戏系统。后端使用 Node.js + TypeScript + Express + SQLite，前端使用 React + TypeScript + Vite + Zustand。每个任务构建在前序任务之上，确保无孤立代码。

## 任务

- [x] 1. 项目初始化与基础设施搭建
  - [x] 1.1 初始化 monorepo 项目结构
    - 创建 `server/` 和 `client/` 两个子项目
    - `server/`：初始化 Node.js + TypeScript 项目，安装 express, better-sqlite3, jsonwebtoken, bcrypt, zod, uuid 等依赖
    - `client/`：使用 Vite 创建 React + TypeScript 项目，安装 axios, zustand, react-router-dom 等依赖
    - 创建 `shared/` 目录存放前后端共享的 TypeScript 类型定义
    - 配置 tsconfig.json（server、client、shared 各一份）
    - _需求: 10.1, 11, 12_

  - [x] 1.2 定义共享类型（shared/types.ts）
    - 实现 `ErosionTier`, `Rarity`, `BreakthroughStage`, `CharacterStats`, `PlayerData`, `PlayerCharacter`, `InventoryItem`, `PlayerBuilding`, `BuildingEffect`, `ErrorResponse` 等类型
    - 实现 API 请求/响应类型：`IdleResult`, `ChallengeResult`, `PullResult`, `CodexProgress` 等
    - _需求: 2.3, 7.1, 7.2, 7.3, 8.1, 11_

  - [x] 1.3 创建游戏配置 JSON 文件与 Zod Schema 验证
    - 基于 `game_config_templates.json` 拆分为独立配置文件：`config_erosion_tiers.json`, `config_characters.json`, `config_chapters.json`, `config_buildings.json`, `config_items.json`, `config_gacha.json`, `config_character_progression.json`, `config_startup_rewards.json`, `config_combat.json`, `config_erosion_recovery.json`
    - 为每个配置文件编写 Zod schema 验证
    - _需求: 10.1, 10.2, 10.4_

  - [x] 1.4 编写配置序列化往返一致性属性测试
    - **Property 25: 配置数据序列化往返一致性**
    - 使用 fast-check 生成有效配置对象，验证 JSON 序列化再解析后与原始对象等价
    - **验证: 需求 10.2, 10.3, 10.5**

  - [x] 1.5 实现 ConfigManager
    - 实现 `load()` 方法：启动时加载所有 JSON 配置到内存
    - 实现各 getter 方法：`getErosionTiers()`, `getCharacter()`, `getChapter()`, `getBuilding()`, `getItem()`, `getGachaPool()`, `getStartupRewards()`, `getCombatConfig()`, `getCharacterProgression()`
    - 配置验证失败时抛出错误阻止服务启动
    - _需求: 10.1, 10.2, 10.3, 10.4_

- [x] 2. 数据库层与数据访问
  - [x] 2.1 初始化 SQLite 数据库与表结构
    - 使用 better-sqlite3 创建数据库连接
    - 编写建表 SQL：users, players, player_characters, player_inventory, player_buildings, player_codex, gacha_logs, resource_logs, newbie_pool_tracker（共9张表）
    - 实现数据库初始化函数，服务启动时自动建表
    - _需求: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6_

  - [x] 2.2 实现数据访问层（Repository）
    - 实现 `UserRepository`：createUser, findByUsername, findById
    - 实现 `PlayerRepository`：create, findById, update, updateResources
    - 实现 `CharacterRepository`：create, findByPlayerId, findById, updateLevel, updateBreakthroughStage
    - 实现 `InventoryRepository`：addItem, removeItem, getItems, getItemQuantity
    - 实现 `BuildingRepository`：create, findByPlayerId, updateLevel
    - 实现 `CodexRepository`：unlock, getProgress, isUnlocked
    - 实现 `GachaLogRepository`：create, getNewbiePoolTracker, updateNewbiePoolTracker
    - 实现 `ResourceLogRepository`：create
    - _需求: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7_

- [x] 3. 检查点 - 基础设施验证
  - 确保所有配置加载正常、数据库建表成功、共享类型无编译错误，如有问题请询问用户。

- [ ] 4. 认证系统
  - [x] 4.1 实现 AuthService
    - 实现 `register()`：校验用户名唯一性，bcrypt 哈希密码，创建用户和玩家数据，初始化新手奖励（侵蚀值0、上限100、灵币/异感0、章节1/关卡1、初始角色、初始物品、初始建筑等级），签发 JWT
    - 实现 `login()`：验证用户名密码，签发 JWT
    - 实现 `verifyToken()`：解析 JWT 提取 playerId
    - _需求: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

  - [x] 4.2 实现认证中间件（authMiddleware）
    - 从 Authorization 头部提取 Bearer token
    - 调用 `AuthService.verifyToken()` 验证令牌
    - 将 playerId 注入 req 对象
    - 无效令牌返回 401
    - _需求: 11.6_

  - [x] 4.3 编写认证系统属性测试
    - **Property 1: 新玩家初始化数据正确**
    - 使用 fast-check 生成有效用户名密码，注册后验证玩家初始数据
    - **验证: 需求 1.6, 2.1, 2.2**

  - [x] 4.4 编写认证往返与安全属性测试
    - **Property 2: 注册-登录往返一致性**
    - **Property 3: 重复用户名注册拒绝**
    - **Property 4: 密码哈希存储**
    - **验证: 需求 1.1, 1.2, 1.3, 1.4, 1.5**

- [ ] 5. 侵蚀值系统
  - [x] 5.1 实现 ErosionManager
    - 实现纯函数 `getTier()`：根据侵蚀百分比返回档位（安全/危险/缠身/魂殇）
    - 实现纯函数 `getDebuffMultiplier()`：安全=1.0, 危险=0.9, 缠身=线性插值(0.75→0.01), 魂殇=0.5
    - 实现纯函数 `canFight()`, `canProceed()`, `isAfkPaused()`
    - 实现 `addErosion()`, `recoverErosion()`, `increaseMaxErosion()` 数据库操作方法
    - _需求: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10_

  - [x] 5.2 编写侵蚀档位属性测试
    - **Property 5: 侵蚀档位分类正确性**
    - 使用 fast-check 生成任意侵蚀值和上限组合，验证档位分类和对应的减益/行为标志
    - **验证: 需求 2.3, 2.4, 2.5, 2.6**

  - [x] 5.3 编写侵蚀回复属性测试
    - **Property 6: 侵蚀值回复不低于零**
    - **Property 7: 新角色和首次突破提升侵蚀上限**
    - **验证: 需求 2.7, 2.8, 2.9, 2.10**

- [ ] 6. 背包系统
  - [x] 6.1 实现 InventoryService
    - 实现 `addItem()`：添加物品，已有则增加数量
    - 实现 `removeItem()`：验证数量充足后扣除，不足时抛出错误
    - 实现 `getItems()`, `getItemQuantity()`, `hasEnough()`
    - _需求: 8.1, 8.2, 8.3, 8.4, 8.5_

  - [x] 6.2 编写背包物品属性测试
    - **Property 23: 背包物品增减往返一致性**
    - 使用 fast-check 生成物品和数量，验证添加后移除恢复原值，超量移除被拒绝
    - **验证: 需求 8.3, 8.4, 8.5**

- [ ] 7. 基建系统
  - [x] 7.1 实现 BaseManager
    - 实现 `upgradeBuilding()`：验证资源充足，扣除资源，提升建筑等级
    - 实现 `getBuildingLevel()`, `getBuildingEffect()`
    - 从 ConfigManager 读取建筑配置
    - _需求: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9_

  - [x] 7.2 编写基建系统属性测试
    - **Property 19: 建筑升级资源扣除与等级提升**
    - **Property 20: 建筑等级提升效果单调递增**
    - **验证: 需求 6.2, 6.3, 6.5, 6.6, 6.7, 6.8**

- [ ] 8. 角色系统
  - [x] 8.1 实现 CharacterManager
    - 实现 `getCharacterStats()`：属性 = base_stat + level × growth_rate
    - 实现 `getEffectiveStats()`：有效属性 = 基础属性 × 侵蚀减益系数
    - 实现 `levelUp()`：验证资源充足和未达等级上限，扣除异感和灵币，等级+1
    - 实现 `breakthrough()`：验证达到阶段上限且材料充足，提升突破阶段，首次突破至通感时调用 ErosionManager.increaseMaxErosion()
    - 从 ConfigManager 读取角色升级/突破消耗配置
    - _需求: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9_

  - [x] 8.2 编写角色系统属性测试
    - **Property 21: 角色升级与突破资源验证**
    - **Property 22: 突破阶段等级上限正确**
    - **验证: 需求 7.3, 7.4, 7.5, 7.6, 7.9**

- [x] 9. 检查点 - 核心子系统验证
  - 确保认证、侵蚀值、背包、基建、角色系统的所有测试通过，如有问题请询问用户。

- [ ] 10. 挂机引擎
  - [x] 10.1 实现 IdleEngine
    - 实现纯函数 `calculateIdleRewards()`：收益 = 基础收益 × 章节系数 × 基建加成 × 经过秒数；魂殇时返回零；超过缓冲区上限时截断
    - 实现 `claimRewards()`：计算离线收益，更新玩家灵币/异感，更新 lastClaimTs，同时计算侵蚀回复
    - _需求: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9_

  - [x] 10.2 编写挂机引擎属性测试
    - **Property 8: 挂机收益计算公式正确性**
    - **Property 9: 挂机缓冲区上限截断**
    - **Property 10: 挂机领取往返一致性**
    - **验证: 需求 3.1, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9**

- [ ] 11. 推图引擎
  - [x] 11.1 实现 StageEngine
    - 实现纯函数 `calculateSuccessRate()`：min(0.95, max(0, baseRate + (stats - difficulty) / 100))
    - 实现 `challenge()`：检查侵蚀档位是否允许战斗，计算成功率，随机判定，成功则推进关卡并发放奖励，BOSS关卡通关解锁下一章节，每次挑战增加1点侵蚀值
    - 支持 rng 参数注入用于测试
    - _需求: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8_

  - [x] 11.2 编写推图引擎属性测试
    - **Property 11: 战斗成功率公式与边界**
    - **Property 12: 挑战结果与关卡推进一致性**
    - **Property 13: 侵蚀过高时拒绝挑战**
    - **验证: 需求 4.2, 4.3, 4.4, 4.5, 4.6, 4.8**

- [ ] 12. 招募系统
  - [x] 12.1 实现 GachaService
    - 实现 `pull()`：根据概率权重随机选取角色，新角色添加到角色列表并解锁图鉴和提升侵蚀上限，重复角色转化为信物
    - 实现新手卡池保底逻辑：记录抽卡次数，第20抽未出SSR+则强制提升
    - 实现 `getAvailablePools()`：返回可用卡池列表
    - 验证货币充足，不足时拒绝
    - 记录抽卡日志
    - 支持 rng 参数注入用于测试
    - _需求: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7_

  - [x] 12.2 编写招募系统属性测试
    - **Property 14: 抽卡结果来自卡池**
    - **Property 15: 重复角色转化为信物**
    - **Property 16: 新手卡池20抽保底**
    - **Property 17: 抽卡日志完整性**
    - **Property 18: 货币不足时拒绝抽卡**
    - **验证: 需求 5.3, 5.4, 5.5, 5.6, 5.7**

- [ ] 13. 图鉴系统
  - [x] 13.1 实现 CodexService
    - 实现 `unlockCharacter()`：首次解锁记录条目，重复解锁幂等
    - 实现 `unlockAnomaly()`：首次解锁记录条目，重复解锁幂等
    - 实现 `getProgress()`：返回已解锁数/总数和条目列表
    - _需求: 9.1, 9.2, 9.3, 9.4, 9.5_

  - [x] 13.2 编写图鉴系统属性测试
    - **Property 24: 图鉴解锁幂等性与进度计算**
    - **验证: 需求 9.2, 9.3, 9.5**

- [ ] 14. API 路由层与错误处理
  - [x] 14.1 实现全局错误处理中间件
    - 统一错误响应格式 `{ error: { code, message, details? } }`
    - 400 参数校验错误（Zod 验证）
    - 401 认证失败
    - 409 用户名重复
    - 500 内部错误（记录日志，不暴露细节）
    - _需求: 11.6, 11.7, 11.8_

  - [x] 14.2 实现 API 路由
    - `POST /api/auth/register` 和 `POST /api/auth/login`（无需认证中间件）
    - `GET /api/player/profile` 和 `GET /api/player/characters`（需认证）
    - `POST /api/idle/claim`（需认证）
    - `POST /api/combat/stage`（需认证）
    - `POST /api/gacha/pull` 和 `GET /api/gacha/pools`（需认证）
    - `POST /api/character/level_up` 和 `POST /api/character/breakthrough`（需认证）
    - `POST /api/building/upgrade`（需认证）
    - `GET /api/inventory`（需认证）
    - `GET /api/codex`（需认证）
    - 每个路由使用 Zod 校验请求参数
    - _需求: 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7_

  - [x] 14.3 实现 Express 应用入口（app.ts / server.ts）
    - 注册所有路由、中间件
    - 启动时调用 ConfigManager.load() 和数据库初始化
    - _需求: 10.2, 10.3_

  - [x] 14.4 编写 API 认证与错误处理属性测试
    - **Property 26: API 认证与错误处理**
    - 使用 fast-check 生成各类请求，验证未认证返回401、参数错误返回400、内部错误返回500且不暴露细节
    - **验证: 需求 11.6, 11.7, 11.8**

- [x] 15. 检查点 - 后端完整验证
  - 确保所有后端服务、API 路由和属性测试通过，如有问题请询问用户。

- [ ] 16. 前端基础设施
  - [x] 16.1 配置前端路由与布局
    - 使用 React Router v6 配置所有路由：`/login`, `/`, `/stage`, `/gacha`, `/base`, `/characters`, `/characters/:id`, `/inventory`, `/codex`, `/settings`
    - 实现路由守卫：未认证时重定向到 `/login`
    - 实现主布局组件（含 TopNav 和 BottomNav）
    - _需求: 1.1, 1.3_

  - [x] 16.2 实现 API 通信层（apiClient）
    - 基于 Axios 封装统一 HTTP 客户端
    - 请求拦截器：自动附加 `Authorization: Bearer <token>`
    - 响应拦截器：401 清除 token 跳转登录、400 解析错误信息、500 通用错误提示、网络超时处理
    - 实现所有 API 方法：auth, player, idle, combat, gacha, character, building, inventory, codex
    - _需求: 11.6, 11.7, 11.8_

  - [x] 16.3 实现 Zustand 状态管理 Stores
    - 实现 `AuthStore`：token 管理、login/register/logout 方法、localStorage 持久化
    - 实现 `PlayerStore`：玩家数据、侵蚀档位/百分比派生计算、fetchProfile
    - 实现 `IdleStore`：挂机收益估算定时器、claimRewards
    - 实现 `CharacterStore`：角色列表、levelUp/breakthrough
    - 实现 `InventoryStore`：物品列表、分类筛选
    - _需求: 1.1, 2.3, 3.7, 7.4, 8.2_

  - [x] 16.4 实现通用 UI 组件
    - `ErosionBar`：侵蚀值进度条，根据档位变色（安全=绿、危险=黄、缠身=橙、魂殇=红）
    - `ResourceDisplay`：资源数值显示（灵币/异感），带图标和产出速率
    - `CharacterCard`：角色卡片，显示稀有度边框颜色、等级
    - `BuildingCard`：建筑卡片，显示等级、效果、升级按钮
    - `ItemSlot`：背包物品格子
    - `ConfirmDialog`：通用确认弹窗
    - `LoadingSpinner`：加载状态指示器
    - `ErrorToast`：错误提示浮层
    - _需求: 2.3, 6.1, 7.1, 8.1_

- [ ] 17. 前端页面实现 - 认证与主界面
  - [x] 17.1 实现登录/注册页（LoginPage）
    - 登录/注册表单切换
    - 输入校验：用户名 3-20 字符、密码 ≥ 6 字符
    - 调用 AuthStore 的 login/register 方法
    - 成功后跳转主界面
    - _需求: 1.1, 1.2, 1.3, 1.4_

  - [x] 17.2 实现主界面（MainPage）
    - 顶部导航栏：角色、背包、图鉴、设置按钮
    - 侵蚀值面板（ErosionPanel）：使用 ErosionBar 组件，显示数值和档位
    - 挂机收集面板（IdlePanel）：灵币/异感实时估算、产出速率、领取按钮、挂机时长进度
    - 底部导航栏：推图、招募、基建按钮
    - _需求: 2.3, 3.1, 3.7_

- [ ] 18. 前端页面实现 - 游戏系统页面
  - [x] 18.1 实现推图页面（StagePage）
    - 章节选择器、当前关卡信息、预估成功率显示
    - 挑战按钮：侵蚀过高时禁用并显示提示
    - 挑战结果展示：成功/失败、奖励、侵蚀值变化
    - _需求: 4.1, 4.2, 4.3, 4.6, 4.8_

  - [x] 18.2 实现招募页面（GachaPage）
    - 卡池选择标签页（标准池/新手池）
    - 抽卡按钮、结果展示（角色卡片、稀有度、是否新角色）
    - 新手池剩余次数和保底进度
    - _需求: 5.1, 5.2, 5.3, 5.5_

  - [x] 18.3 实现基建页面（BasePage）
    - 五种建筑卡片列表，使用 BuildingCard 组件
    - 显示当前等级、效果、升级消耗
    - 资源不足时升级按钮置灰
    - _需求: 6.1, 6.2, 6.3_

  - [x] 18.4 实现角色列表页（CharacterListPage）与角色详情页（CharacterDetailPage）
    - 列表页：角色卡片网格，按稀有度/等级排序
    - 详情页：属性面板（含侵蚀减益后有效值）、升级按钮、突破按钮
    - 资源不足时按钮置灰
    - _需求: 7.1, 7.3, 7.4, 7.5, 7.6_

  - [x] 18.5 实现背包页面（InventoryPage）
    - 分类标签页：贵重品/装备/资源/信物
    - 物品网格，使用 ItemSlot 组件
    - 点击物品显示详情弹窗
    - _需求: 8.1, 8.2_

  - [x] 18.6 实现图鉴页面（CodexPage）
    - 双标签页：角色图鉴/诡异图鉴
    - 收集进度条
    - 已解锁条目显示详情，未解锁显示剪影
    - _需求: 9.1, 9.4, 9.5_

  - [x] 18.7 实现设置页面（SettingsPage）
    - 账号信息显示
    - 登出按钮（调用 AuthStore.logout）
    - _需求: 1.1_

- [x] 19. 检查点 - 前端页面验证
  - 确保所有前端页面渲染正常、路由跳转正确、API 调用链路通畅，如有问题请询问用户。

- [ ] 20. 前后端集成与最终验证
  - [x] 20.1 前后端联调与 CORS 配置
    - 配置 Express CORS 中间件允许前端开发服务器访问
    - 验证完整用户流程：注册 → 登录 → 查看主界面 → 领取挂机收益 → 推图 → 抽卡 → 升级角色 → 升级建筑
    - _需求: 11.1, 11.2, 11.3, 11.4, 11.5_

  - [x] 20.2 编写前端组件单元测试
    - 使用 React Testing Library 测试登录表单输入校验
    - 测试 ErosionBar 档位颜色映射
    - 测试 Zustand Store 状态更新逻辑
    - _需求: 1.1, 2.3_

- [x] 21. 最终检查点 - 全系统验证
  - 确保所有后端属性测试和单元测试通过，前端编译无错误，前后端联调正常，如有问题请询问用户。

## 备注

- 标记 `*` 的任务为可选任务，可跳过以加速 MVP 开发
- 每个任务引用了具体的需求编号，确保需求可追溯
- 检查点任务用于阶段性验证，确保增量开发的正确性
- 属性测试验证设计文档中的正确性属性（Property 1-26），单元测试覆盖具体边界条件
- 所有属性测试使用 Vitest + fast-check，每个属性至少运行 100 次迭代
