# 概述（Overview）

《雨中墓城》是一款网页放置卡牌RPG游戏，采用前后端分离架构。后端使用 Node.js + TypeScript 构建 RESTful API 服务，前端使用 React + TypeScript + Vite 构建单页应用（SPA）。核心游戏逻辑全部在服务端执行，确保数据安全和防作弊；前端负责界面渲染、用户交互和状态展示。

## 技术栈选型

### 后端

- **运行时**：Node.js + TypeScript
- **Web 框架**：Express.js
- **数据库**：SQLite（通过 better-sqlite3），MVP 阶段轻量部署，后续可迁移至 PostgreSQL
- **认证**：JWT（jsonwebtoken）+ bcrypt 密码哈希
- **配置管理**：静态 JSON 文件 + Zod schema 验证
- **测试**：Vitest + fast-check（属性测试）

### 前端

- **框架**：React 18 + TypeScript
- **构建工具**：Vite
- **路由**：React Router v6
- **状态管理**：Zustand（轻量、TypeScript 友好）
- **HTTP 客户端**：Axios（拦截器统一处理认证和错误）
- **UI 样式**：CSS Modules（避免样式冲突，适合游戏主题定制）
- **测试**：Vitest + React Testing Library + fast-check（属性测试）

## 选型理由

- TypeScript 前后端统一，类型安全，减少运行时错误
- SQLite 零配置部署，适合 MVP 快速迭代
- Express.js 生态成熟，中间件丰富
- Zod 在运行时验证 JSON 配置，确保类型安全
- fast-check 是 JS/TS 生态中最成熟的属性测试库
- React + Vite 开发体验好，HMR 快速，适合网页游戏开发
- Zustand 比 Redux 轻量，API 简洁，适合中等复杂度的游戏状态管理
- React Router v6 支持嵌套路由和布局路由，适合游戏多页面结构
