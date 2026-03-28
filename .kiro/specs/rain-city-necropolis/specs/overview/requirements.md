# 需求文档

## 简介

《雨中墓城》是一款以现代都市灵异为背景的网页放置卡牌RPG游戏。玩家扮演"灵异调查员"，在永不停歇的雨幕中探索神秘的墓城。游戏以侵蚀值系统为核心资源管理机制，结合挂机收集、角色养成、推图战斗、招募抽卡和庇护所基建等系统，形成"成长→推进→冒险→再成长"的核心循环。本文档定义了MVP版本的全部功能需求。

## 术语表

- **系统（System）**：《雨中墓城》游戏系统的总称
- **侵蚀值管理器（Erosion_Manager）**：负责侵蚀值计算、档位判定、回复和上限管理的子系统
- **挂机引擎（Idle_Engine）**：负责挂机资源产出计算和离线收益结算的子系统
- **推图引擎（Stage_Engine）**：负责关卡挑战、战斗检定和章节推进的子系统
- **招募系统（Gacha_System）**：负责卡池管理、抽卡概率计算和角色获取的子系统
- **基建管理器（Base_Manager）**：负责庇护所建筑升级和效果计算的子系统
- **角色管理器（Character_Manager）**：负责角色升级、突破和属性计算的子系统
- **背包系统（Inventory_System）**：负责物品存储、分类和数量管理的子系统
- **图鉴系统（Codex_System）**：负责角色图鉴和诡异图鉴收集记录的子系统
- **认证系统（Auth_System）**：负责用户注册、登录和会话管理的子系统
- **侵蚀值（Erosion）**：玩家探索墓城时累积的精神污染值，影响角色属性和游戏行为
- **灵币（Ling_Coin）**：基础货币，用于角色升级和建筑升级
- **异感（Yi_Gan）**：角色升级所需的经验素材
- **侵蚀档位（Erosion_Tier）**：根据侵蚀值百分比划分的四个等级：安全、危险、缠身、魂殇
- **突破阶段（Breakthrough_Stage）**：角色成长的三个阶段：凡躯、通感、不朽
- **章节系数（Chapter_Coefficient）**：每个章节对应的挂机收益倍率
- **基建加成（Base_Bonus）**：庇护所建筑提供的各类加成效果
- **检定式战斗（Check_Battle）**：基于成功率概率判定的战斗方式
- **信物（Token）**：重复获得已拥有角色时转化的道具

## 需求

### 需求 1：用户认证

**用户故事：** 作为玩家，我希望能够注册和登录账号，以便保存和恢复游戏进度。

#### 验收标准

1. WHEN 玩家提交有效的用户名和密码进行注册, THE Auth_System SHALL 创建新用户账号并返回认证令牌
2. WHEN 玩家提交已存在的用户名进行注册, THE Auth_System SHALL 返回用户名已被占用的错误提示
3. WHEN 玩家提交正确的用户名和密码进行登录, THE Auth_System SHALL 验证凭据并返回认证令牌
4. WHEN 玩家提交错误的用户名或密码进行登录, THE Auth_System SHALL 返回认证失败的错误提示
5. THE Auth_System SHALL 使用安全哈希算法存储用户密码，禁止明文存储
6. WHEN 新用户首次注册成功, THE System SHALL 初始化玩家数据：侵蚀值为0、侵蚀上限为100、灵币和异感为0、当前章节为1、当前关卡为1，并发放新手初始奖励

### 需求 2：侵蚀值系统

**用户故事：** 作为玩家，我希望有一个侵蚀值机制来增加探索的风险与策略性，以便在推图和休息之间做出有意义的决策。

#### 验收标准

1. THE Erosion_Manager SHALL 维护每位玩家的当前侵蚀值，初始值为0
2. THE Erosion_Manager SHALL 维护每位玩家的侵蚀上限，初始值为100
3. WHEN 玩家的侵蚀值处于0至侵蚀上限49%之间（安全档位）, THE Erosion_Manager SHALL 不对角色属性施加任何减益效果
4. WHEN 玩家的侵蚀值处于侵蚀上限50%至69%之间（危险档位）, THE Erosion_Manager SHALL 对所有角色的全属性施加-10%的减益效果
5. WHEN 玩家的侵蚀值处于侵蚀上限70%至89%之间（缠身档位）, THE Erosion_Manager SHALL 对所有角色的全属性施加-25%的减益效果，并禁止玩家进行推图操作
6. WHEN 玩家的侵蚀值处于侵蚀上限90%至100%之间（魂殇档位）, THE Erosion_Manager SHALL 对所有角色的全属性施加-50%的减益效果，并禁止战斗、暂停挂机产出
7. THE Erosion_Manager SHALL 以每分钟1点的基础速率自然回复（降低）玩家的侵蚀值，侵蚀值最低降至0
8. WHEN 主控室等级提升, THE Erosion_Manager SHALL 根据主控室等级提升侵蚀值的自然回复速率
9. WHEN 玩家首次获得一名新角色, THE Erosion_Manager SHALL 将该玩家的侵蚀上限永久提升5点
10. WHEN 玩家的角色首次突破至通感阶段, THE Erosion_Manager SHALL 将该玩家的侵蚀上限永久提升5点

### 需求 3：挂机收集系统

**用户故事：** 作为玩家，我希望在离线或不操作时也能自动积累资源，以便利用碎片化时间进行游戏。

#### 验收标准

1. THE Idle_Engine SHALL 按照公式"每秒收益 = 基础收益 × 章节系数 × 基建加成"持续计算玩家的挂机资源产出
2. THE Idle_Engine SHALL 产出三种资源：灵币、异感和特殊材料
3. THE Idle_Engine SHALL 根据玩家当前已通关的最高章节确定章节系数
4. WHEN 玩家的侵蚀值处于魂殇档位, THE Idle_Engine SHALL 暂停该玩家的所有挂机资源产出
5. THE Idle_Engine SHALL 将累积的挂机资源存储在缓冲区中，缓冲区上限由仓库等级决定，初始上限为8小时产出量，最高为24小时产出量
6. WHEN 挂机缓冲区达到上限, THE Idle_Engine SHALL 停止累积新的资源，直到玩家领取
7. WHEN 玩家请求领取挂机收益, THE Idle_Engine SHALL 计算自上次领取以来的累积资源，将资源添加到玩家账户，并重置领取时间戳
8. WHEN 玩家上线, THE Idle_Engine SHALL 根据上次领取时间戳与当前时间的差值计算离线期间的累积资源
9. IF 离线时间超过缓冲区上限对应的时长, THEN THE Idle_Engine SHALL 仅计算缓冲区上限对应时长的资源产出

### 需求 4：推图系统

**用户故事：** 作为玩家，我希望通过挑战关卡来推进剧情和解锁新内容，以便获得成就感和更高的挂机收益。

#### 验收标准

1. THE Stage_Engine SHALL 将关卡组织为章节-关卡结构，每章包含100个关卡，每章最后一关为BOSS关卡
2. WHEN 玩家发起关卡挑战, THE Erosion_Manager SHALL 将该玩家的侵蚀值增加1点，无论挑战成功或失败
3. WHEN 玩家的侵蚀值处于缠身或魂殇档位, THE Stage_Engine SHALL 拒绝玩家的关卡挑战请求
4. THE Stage_Engine SHALL 使用检定式战斗计算挑战结果，成功率公式为：成功率 = min(0.95, 基础成功率 + (玩家总属性 - 关卡难度) / 100)
5. THE Stage_Engine SHALL 将成功率的下限设为0，上限设为0.95
6. WHEN 玩家挑战成功, THE Stage_Engine SHALL 将玩家的当前关卡推进至下一关，并发放关卡奖励
7. WHEN 玩家成功击败章节BOSS, THE Stage_Engine SHALL 解锁下一章节，并更新玩家的最高通关章节记录
8. WHEN 玩家挑战失败, THE Stage_Engine SHALL 保持玩家的当前关卡不变，仅扣除侵蚀值

### 需求 5：招募系统

**用户故事：** 作为玩家，我希望通过抽卡获得新角色，以便丰富我的队伍组合和策略选择。

#### 验收标准

1. THE Gacha_System SHALL 提供三种卡池类型：标准卡池（常驻）、限定卡池（限时开放）和新手卡池（前20抽保底）
2. THE Gacha_System SHALL 按照以下概率分配抽卡结果：UR稀有度2%、SSR稀有度8%、SR稀有度30%、R稀有度60%
3. WHEN 玩家执行抽卡操作, THE Gacha_System SHALL 根据卡池概率随机选取一名角色并添加到玩家的角色列表中
4. WHEN 玩家抽到已拥有的角色, THE Gacha_System SHALL 将重复角色转化为对应稀有度的角色信物
5. WHEN 玩家在新手卡池中完成20次抽卡且未获得SSR或更高稀有度角色, THE Gacha_System SHALL 保证第20次抽卡结果为SSR或更高稀有度
6. THE Gacha_System SHALL 记录每次抽卡操作的日志，包含玩家标识、卡池类型、抽卡结果和时间戳
7. WHEN 玩家抽卡所需货币不足, THE Gacha_System SHALL 拒绝抽卡请求并返回货币不足的提示

### 需求 6：基建系统（庇护所）

**用户故事：** 作为玩家，我希望建设和升级庇护所中的各类建筑，以便获得持续的被动加成来增强游戏体验。

#### 验收标准

1. THE Base_Manager SHALL 管理五种建筑：主控室、仓库、训练室、炼金台和研究室，每种建筑拥有独立的等级
2. WHEN 玩家请求升级建筑, THE Base_Manager SHALL 验证玩家拥有足够的升级所需资源，扣除资源后提升建筑等级
3. WHEN 玩家升级所需资源不足, THE Base_Manager SHALL 拒绝升级请求并返回资源不足的提示
4. WHEN 主控室等级提升, THE Base_Manager SHALL 提升侵蚀值的自然回复速率
5. WHEN 仓库等级提升, THE Base_Manager SHALL 提升挂机资源缓冲区的存储上限
6. WHEN 训练室等级提升, THE Base_Manager SHALL 提升未上阵角色的挂机经验获取速率
7. WHEN 炼金台等级提升, THE Base_Manager SHALL 解锁更高级的材料合成和转换配方
8. WHEN 研究室等级提升, THE Base_Manager SHALL 解锁更高级的灵异物品强化选项
9. THE Base_Manager SHALL 从静态配置文件中读取每种建筑各等级的升级消耗和效果数值


### 需求 7：角色系统

**用户故事：** 作为玩家，我希望培养和强化我的角色，以便提升战斗能力并挑战更高难度的关卡。

#### 验收标准

1. THE Character_Manager SHALL 为每个角色维护三项基础属性：生命、攻击和防御
2. THE Character_Manager SHALL 支持四种角色稀有度：R、SR、SSR和UR
3. THE Character_Manager SHALL 实现三段突破系统：凡躯阶段（等级上限40级）、通感阶段（等级上限60级）和不朽阶段（等级上限100级）
4. WHEN 玩家请求角色升级, THE Character_Manager SHALL 验证玩家拥有足够的异感和灵币，扣除资源后提升角色等级
5. WHEN 角色等级达到当前突破阶段的上限, THE Character_Manager SHALL 阻止继续升级，直到玩家完成突破操作
6. WHEN 玩家请求角色突破, THE Character_Manager SHALL 验证角色已达到当前阶段等级上限且玩家拥有足够的突破材料，完成突破后提升角色的等级上限
7. WHEN 角色首次突破至通感阶段, THE Character_Manager SHALL 通知 Erosion_Manager 提升玩家的侵蚀上限
8. THE Character_Manager SHALL 从静态配置文件中读取角色升级和突破所需的资源消耗数值
9. WHEN 玩家升级或突破所需资源不足, THE Character_Manager SHALL 拒绝操作并返回资源不足的提示

### 需求 8：背包系统

**用户故事：** 作为玩家，我希望管理我获得的各类物品，以便查看和使用它们。

#### 验收标准

1. THE Inventory_System SHALL 将物品分为四个类别：贵重品、装备、资源和信物
2. THE Inventory_System SHALL 为每位玩家维护物品列表，记录物品模板标识和数量
3. WHEN 玩家获得物品, THE Inventory_System SHALL 将物品添加到对应类别中，若已存在相同物品则增加数量
4. WHEN 玩家消耗物品, THE Inventory_System SHALL 验证物品数量充足后扣除对应数量
5. IF 玩家消耗物品时数量不足, THEN THE Inventory_System SHALL 拒绝操作并返回物品不足的提示

### 需求 9：图鉴系统

**用户故事：** 作为玩家，我希望查看已收集的角色和遭遇的诡异事件记录，以便获得收集成就感。

#### 验收标准

1. THE Codex_System SHALL 维护两类图鉴：角色图鉴和诡异图鉴
2. WHEN 玩家首次获得一名角色, THE Codex_System SHALL 在角色图鉴中解锁该角色的条目
3. WHEN 玩家首次遭遇一种诡异事件, THE Codex_System SHALL 在诡异图鉴中解锁该事件的条目
4. THE Codex_System SHALL 展示每个图鉴条目的详细信息，包括名称、描述和图片
5. THE Codex_System SHALL 展示图鉴的总收集进度（已解锁数量/总数量）

### 需求 10：静态配置数据管理

**用户故事：** 作为开发者，我希望通过JSON配置文件管理游戏数值，以便在不修改代码的情况下调整游戏平衡。

#### 验收标准

1. THE System SHALL 从JSON配置文件中加载以下游戏数据：角色模板（config_characters.json）、章节配置（config_chapters.json）、侵蚀档位（config_erosion_tiers.json）、物品模板（config_items.json）、建筑升级（config_buildings.json）、角色升级和突破消耗（config_character_progression.json）和新手初始奖励（config_startup_rewards.json）
2. THE System SHALL 在服务启动时加载并验证所有配置文件的格式正确性
3. IF 配置文件格式不正确或缺失, THEN THE System SHALL 记录错误日志并阻止服务启动
4. THE System SHALL 提供配置数据的解析器，将JSON文件解析为类型安全的数据结构
5. FOR ALL 有效的配置数据对象, 解析后再序列化回JSON再解析 SHALL 产生与原始对象等价的结果（往返一致性）

### 需求 11：API接口层

**用户故事：** 作为前端开发者，我希望有清晰定义的API接口，以便前端页面能够与后端系统交互。

#### 验收标准

1. THE System SHALL 提供 POST /api/idle/claim 接口用于领取挂机收益
2. THE System SHALL 提供 POST /api/combat/stage 接口用于挑战关卡
3. THE System SHALL 提供 POST /api/gacha/pull 接口用于执行抽卡操作
4. THE System SHALL 提供 POST /api/character/level_up 接口用于角色升级
5. THE System SHALL 提供 POST /api/building/upgrade 接口用于建筑升级
6. WHEN API接口收到未携带有效认证令牌的请求, THE System SHALL 返回401未授权状态码
7. WHEN API接口收到参数格式错误的请求, THE System SHALL 返回400错误状态码和描述性错误信息
8. IF API接口处理过程中发生内部错误, THEN THE System SHALL 返回500状态码，记录错误日志，且不向客户端暴露内部实现细节

### 需求 12：数据持久化

**用户故事：** 作为玩家，我希望我的游戏数据被安全地保存，以便随时恢复游戏进度。

#### 验收标准

1. THE System SHALL 持久化存储以下玩家数据：用户账号信息、侵蚀值和侵蚀上限、货币资源（灵币和异感）、关卡进度（最高章节和最高关卡）、上次领取挂机收益的时间戳
2. THE System SHALL 持久化存储玩家拥有的角色数据，包括角色模板标识、等级、突破阶段和是否首次突破
3. THE System SHALL 持久化存储玩家的背包数据，包括物品模板标识和数量
4. THE System SHALL 持久化存储玩家的庇护所建筑数据，包括每种建筑的等级
5. THE System SHALL 记录抽卡日志，包含玩家标识、卡池类型、抽卡结果和时间戳
6. THE System SHALL 记录资源变动日志，包含玩家标识、资源类型、变动数量、变动原因和时间戳
7. WHEN 任何修改玩家数据的操作完成, THE System SHALL 将变更持久化到数据库中，确保数据一致性
