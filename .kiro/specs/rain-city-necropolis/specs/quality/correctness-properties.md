# 正确性属性（Correctness Properties）

*属性（Property）是指在系统所有有效执行中都应成立的特征或行为——本质上是对系统应做什么的形式化陈述。属性是人类可读规格说明与机器可验证正确性保证之间的桥梁。*

## Property 1: 新玩家初始化数据正确

*For any* 有效的用户名和密码组合，注册成功后查询该玩家数据，侵蚀值应为0、侵蚀上限应为100、灵币和异感应为0、当前章节应为1、当前关卡应为1。

**Validates: Requirements 1.6, 2.1, 2.2**

## Property 2: 注册-登录往返一致性

*For any* 有效的用户名和密码组合，先注册再用相同凭据登录，应成功返回认证令牌；用不同密码登录应失败。

**Validates: Requirements 1.1, 1.3, 1.4**

## Property 3: 重复用户名注册拒绝

*For any* 已注册的用户名，再次使用该用户名注册应返回错误，且不影响原有账号。

**Validates: Requirements 1.2**

## Property 4: 密码哈希存储

*For any* 注册用户，数据库中存储的 password_hash 字段值不应等于用户提交的明文密码。

**Validates: Requirements 1.5**

## Property 5: 侵蚀档位分类正确性

*For any* 侵蚀值和侵蚀上限的组合，`getTier` 返回的档位应满足：0-49% 为安全、50-69% 为危险、70-89% 为缠身、90-100% 为魂殇；且对应的 `getDebuffMultiplier`、`canFight`、`canProceed`、`isAfkPaused` 返回值应与档位规则一致。

**Validates: Requirements 2.3, 2.4, 2.5, 2.6**

## Property 6: 侵蚀值回复不低于零

*For any* 侵蚀值、回复时长和主控室等级的组合，回复后的侵蚀值应 ≥ 0 且 ≤ 回复前的值；更高的主控室等级应产生更大的回复量（或相等，当侵蚀值已为0时）。

**Validates: Requirements 2.7, 2.8**

## Property 7: 新角色和首次突破提升侵蚀上限

*For any* 玩家，首次获得新角色后侵蚀上限应增加5点；角色首次突破至通感阶段后侵蚀上限应再增加5点。

**Validates: Requirements 2.9, 2.10**

## Property 8: 挂机收益计算公式正确性

*For any* 有效的基础收益、章节系数、基建加成和经过时间的组合，`calculateIdleRewards` 的结果应等于 基础收益 × 章节系数 × 基建加成 × 经过秒数；当 `isAfkPaused` 为 true 时，结果应为零。

**Validates: Requirements 3.1, 3.4**

## Property 9: 挂机缓冲区上限截断

*For any* 经过时间超过缓冲区上限的情况，`calculateIdleRewards` 的结果应等于缓冲区上限时长对应的产出量，且 `cappedAtBuffer` 应为 true。

**Validates: Requirements 3.5, 3.6, 3.9**

## Property 10: 挂机领取往返一致性

*For any* 玩家，领取挂机收益后，玩家的灵币和异感应增加对应数量，且 `lastClaimTs` 应更新为当前时间。

**Validates: Requirements 3.7, 3.8**

## Property 11: 战斗成功率公式与边界

*For any* 玩家总属性、关卡难度和基础成功率的组合，`calculateSuccessRate` 的结果应等于 `min(0.95, max(0, baseRate + (stats - difficulty) / 100))`，且结果始终在 [0, 0.95] 范围内。

**Validates: Requirements 4.4, 4.5**

## Property 12: 挑战结果与关卡推进一致性

*For any* 关卡挑战，成功时当前关卡应推进至下一关；失败时当前关卡应保持不变；无论成功或失败，侵蚀值应增加1点。

**Validates: Requirements 4.2, 4.6, 4.8**

## Property 13: 侵蚀过高时拒绝挑战

*For any* 侵蚀值处于缠身或魂殇档位的玩家，发起关卡挑战应被拒绝，且玩家状态不变。

**Validates: Requirements 4.3**

## Property 14: 抽卡结果来自卡池

*For any* 抽卡操作，结果角色应属于该卡池的可用角色列表；结果稀有度应与角色模板的稀有度一致。

**Validates: Requirements 5.3**

## Property 15: 重复角色转化为信物

*For any* 抽卡结果为玩家已拥有的角色时，应产生对应稀有度的信物，且不重复添加角色。

**Validates: Requirements 5.4**

## Property 16: 新手卡池20抽保底

*For any* 在新手卡池中连续20次抽卡的序列，至少有一次结果的稀有度为 SSR 或 UR。

**Validates: Requirements 5.5**

## Property 17: 抽卡日志完整性

*For any* 抽卡操作，应生成包含玩家标识、卡池类型、抽卡结果和时间戳的日志记录。

**Validates: Requirements 5.6**

## Property 18: 货币不足时拒绝抽卡

*For any* 货币不足的玩家，抽卡请求应被拒绝，且玩家状态不变。

**Validates: Requirements 5.7**

## Property 19: 建筑升级资源扣除与等级提升

*For any* 建筑和拥有足够资源的玩家，升级后建筑等级应增加1，玩家资源应减少对应消耗量；资源不足时应拒绝升级且状态不变。

**Validates: Requirements 6.2, 6.3**

## Property 20: 建筑等级提升效果单调递增

*For any* 建筑类型，更高等级的效果数值应大于或等于较低等级的效果数值（主控室回复速率、仓库缓冲上限、训练室经验速率、研究室强化上限）。

**Validates: Requirements 6.5, 6.6, 6.7, 6.8**

## Property 21: 角色升级与突破资源验证

*For any* 角色升级或突破操作，资源充足时应成功（等级+1或阶段提升）并扣除资源；资源不足或未达等级上限时应拒绝且状态不变；等级达到当前阶段上限时应阻止继续升级。

**Validates: Requirements 7.4, 7.5, 7.6, 7.9**

## Property 22: 突破阶段等级上限正确

*For any* 角色，凡躯阶段等级上限为40、通感阶段为60、不朽阶段为100。

**Validates: Requirements 7.3**

## Property 23: 背包物品增减往返一致性

*For any* 物品和正整数数量，添加 N 个物品后再移除 N 个，物品数量应恢复原值；移除数量超过持有量时应被拒绝且数量不变。

**Validates: Requirements 8.3, 8.4, 8.5**

## Property 24: 图鉴解锁幂等性与进度计算

*For any* 角色或诡异事件，首次解锁后图鉴应包含该条目；重复解锁应为幂等操作（不增加计数）；收集进度应等于已解锁数量除以总数量。

**Validates: Requirements 9.2, 9.3, 9.5**

## Property 25: 配置数据序列化往返一致性

*For any* 有效的配置数据对象，序列化为 JSON 再解析回对象应产生与原始对象等价的结果；无效的配置数据应在验证时抛出错误。

**Validates: Requirements 10.2, 10.3, 10.5**

## Property 26: API 认证与错误处理

*For any* API 请求，未携带有效令牌时应返回 401；参数格式错误时应返回 400 和描述性错误信息；内部错误时应返回 500 且响应体不包含内部实现细节。

**Validates: Requirements 11.6, 11.7, 11.8**
