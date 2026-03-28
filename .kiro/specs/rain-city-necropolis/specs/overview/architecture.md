# 架构（Architecture）

系统采用前后端分离的分层架构：

```mermaid
graph TD
    subgraph 前端 - React SPA
        Pages[页面层] --> Components[组件层]
        Components --> Stores[状态管理 - Zustand]
        Stores --> APIClient[API 通信层 - Axios]
    end

    subgraph 后端 - Express API
        APIRoutes[API 路由层] --> AuthMW[认证中间件]
        AuthMW --> Controllers[控制器层]
        Controllers --> Services[服务层 / 游戏引擎]
        Services --> Repos[数据访问层]
        Repos --> DB[(SQLite 数据库)]
        Services --> Config[配置管理器]
        Config --> JSON[JSON 配置文件]
    end

    APIClient -->|HTTP REST| APIRoutes
```

## 后端分层职责

| 层级 | 职责 | 示例 |
|------|------|------|
| API 路由层 | 路由定义、请求参数校验 | `POST /api/gacha/pull` |
| 认证中间件 | JWT 验证、用户身份提取 | `authMiddleware` |
| 控制器层 | 请求/响应转换、调用服务层 | `GachaController.pull()` |
| 服务层 | 核心游戏逻辑、跨系统协调 | `GachaService`, `ErosionManager` |
| 数据访问层 | SQL 操作、数据映射 | `PlayerRepository` |
| 配置管理器 | JSON 加载、Zod 验证、缓存 | `ConfigManager` |

## 前端分层职责

| 层级 | 职责 | 示例 |
|------|------|------|
| 页面层 | 路由对应的顶层页面组件 | `MainPage`, `StagePage`, `GachaPage` |
| 组件层 | 可复用的 UI 组件 | `ErosionBar`, `CharacterCard`, `BuildingPanel` |
| 状态管理层 | 全局游戏状态、派生计算 | `usePlayerStore`, `useIdleStore` |
| API 通信层 | HTTP 请求封装、认证拦截、错误处理 | `apiClient`, `authInterceptor` |

## 前端路由结构

| 路径 | 页面 | 说明 |
|------|------|------|
| `/login` | 登录/注册页 | 未认证时的入口 |
| `/` | 主界面 | 侵蚀值、挂机收集、导航 |
| `/stage` | 推图页面 | 章节关卡列表、挑战操作 |
| `/gacha` | 招募页面 | 卡池选择、抽卡动画 |
| `/base` | 基建页面 | 庇护所建筑升级 |
| `/characters` | 角色列表页 | 已拥有角色一览 |
| `/characters/:id` | 角色详情页 | 升级、突破操作 |
| `/inventory` | 背包页面 | 物品分类查看 |
| `/codex` | 图鉴页面 | 角色图鉴、诡异图鉴 |
| `/settings` | 设置页面 | 账号设置、登出 |

## 系统间交互

```mermaid
graph LR
    Stage[推图引擎] -->|挑战增加侵蚀| Erosion[侵蚀值管理器]
    Idle[挂机引擎] -->|查询侵蚀档位| Erosion
    Gacha[招募系统] -->|新角色通知| Erosion
    Gacha -->|新角色通知| Codex[图鉴系统]
    Gacha -->|重复角色转信物| Inventory[背包系统]
    Character[角色管理器] -->|突破通知| Erosion
    Character -->|消耗资源| Inventory
    Base[基建管理器] -->|消耗资源| Inventory
    Idle -->|查询基建加成| Base
    Stage -->|查询角色属性| Character
    Stage -->|查询侵蚀减益| Erosion
```
