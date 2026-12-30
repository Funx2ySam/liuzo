# Liuzo · Emby 亲友观影与管理平台 — 技术规格书（SPEC）

> 本文档基于 [Liuzo · Emby 管理原型 - 暗场原型.html](../Liuzo%20·%20Emby%20管理原型%20-%20暗场原型.html) 全部 21 个画板拆解而成，作为后端与前端实现的唯一权威契约。

---

## 1. 技术栈与运行环境

- **Node.js**: v26.x，包管理器 **pnpm**（Monorepo workspace）
- **前端 (`apps/web`)**: React 19 + Vite + TypeScript + React Router v7 + TanStack Query v5 + **Tailwind CSS + shadcn/ui** + **Recharts** + Lucide React
- **后端 (`apps/server`)**: **Fastify v5** + TypeScript + Zod + `@fastify/cookie` + `@fastify/static` + `@fastify/cors`
- **数据库 (`apps/server/src/db`)**: **SQLite + Drizzle ORM**（单文件 `data/liuzo.db`）。
  - ⚠️ **Node v26 Windows 兼容性要求**：优先验证 `drizzle-orm` 驱动在 Node v26 Windows 下零原生编译报错（推荐 `drizzle-orm/node-sqlite` 或 `@libsql/client` 本地 `file:./data/liuzo.db`；若使用 `better-sqlite3` 必须确认当前环境可直接安装运行无编译失败）。
- **共享契约 (`packages/shared`)**: 前后端共享的 TypeScript 类型、状态枚举与 Zod 校验 Schema。
- **单进程交付**：生产构建后，Fastify 同时提供 `/api/*` 与 `apps/web/dist` 静态资源（含 SPA fallback），开发期 Vite 通过 proxy 转发 `/api` 到 Fastify（如 `http://localhost:3001`）。

---

## 2. 视觉设计系统（「暗场影院」风格）

### 2.1 色彩 Token
- **主背景**: `#0B0C0E`（暗场黑，强制 `color-scheme: dark`）
- **表面/卡片**:
  - 常规玻璃卡片: `rgba(255,255,255,0.045)` + `inset 0 1px 0 rgba(255,255,255,0.08), inset 0 0 0 1px rgba(255,255,255,0.05)`
  - 浮层/次级按钮: `rgba(255,255,255,0.09)` + `inset 0 1px 0 rgba(255,255,255,0.14), inset 0 0 0 1px rgba(255,255,255,0.06)`
  - 移动端底部胶囊导航: `#26262A`
  - 右侧管理抽屉: `#17181B`
  - 凹陷输入框: `rgba(0,0,0,0.38)` + `inset 0 2px 5px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(255,255,255,0.07)`
- **文字**:
  - 主文字: `#F3EFE8`
  - 次级文字: `#C5BFB6` / `#B0AAA1`
  - 占位符: `#A39D94`
  - 琥珀按钮深色文字: `#2A1808`
- **主强调色（琥珀放映机光束）**:
  - 主按钮渐变: `linear-gradient(#FBE3BF, #EDBF85)`，阴影 `inset 0 1px 0 rgba(255,255,255,0.7), 0 14px 30px -12px rgba(237,170,96,0.5)`
  - 亮琥珀高亮/链接/聚焦框: `#F2C48C`
  - 图表折线与进度条暖金: `#D08A45`（面积渐变 `rgba(208,138,69,0.34)` → `0`）
  - 影票有效态渐变: `linear-gradient(155deg, #FCE9CB, #E9B677 70%, #D99B5C)`
  - 顶部氛围径向光晕: `radial-gradient(closest-side, rgba(214,136,92,0.28~0.36), rgba(120,80,96,0.11~0.13) 55%, rgba(0,0,0,0))`
- **语义状态色**:
  - 已入库 / 已连接 / 成功: `#A9D0A4`
  - 正在找 / 活跃高亮: `#F2C48C`
  - 找不到 / 失败 / Emby 断开 / 停用警告: `#EB9C8C` / `#F0A090`
  - 等待处理 / 未入库: `#B0AAA1`

### 2.2 字体与特征元素
- 字体栈：`Manrope, 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif`（可引用 Google Fonts 或优雅回退）。
- 指标大数字：`font-weight: 300`，`letter-spacing: -0.03em`，`font-variant-numeric: tabular-nums`。
- **品牌 Logo**：影院座椅线框 SVG（`viewBox="0 0 24 24"`，`M7 12V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v6` / `M4 11v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5` / `M7 14h10M7 18v2M17 18v2`）+ `Liuzo`。
- **定制 SVG 资产**：
  - `docs/prototype-assets/login-poster.svg`：用户登录海报
  - `docs/prototype-assets/hero-wide.svg`：宽屏 Hero/正在播放背景
  - **影票缺口卡（TicketCard）**：左右半圆缺口 CSS `mask` + 虚线撕票口，桌面邀请注册页微倾 `-3deg`
  - **聚光灯空座椅 SVG**：用于管理端「现在空场」与「邀请失效（这个座位已经有人了）」
  - **放映机舞台 SVG**：用于 `/admin/login`（≥1120px 宽屏展示光束、尘埃光点与旋转胶片盘 `lz-reel`，支持 `prefers-reduced-motion`）
  - **Mock 海报**：为原型中 10 部演示影片（`慢船`、`第七月台`、`山的另一侧`、`花房夏天`、`白塔来信`、`玻璃海岸`、`零点列车`、`风车镇`、`旧城雨季`、`夜航灯`）提供内联高质量胶片质感 SVG 海报，确保 Mock 模式下无任何破图！

---

## 3. 数据库 Schema（SQLite + Drizzle）

1. **`users`**
   - `id` (text PK, UUID)
   - `embyUserId` (text unique, not null)
   - `username` (text unique, not null)
   - `displayName` (text, not null)
   - `isAdmin` (integer boolean, default 0)
   - `maxStreams` (integer, default 2) — 1 | 2 | 3
   - `allowedLibrariesJson` (text, default `'[]'`) — 允许访问的媒体库 ID/名称列表
   - `expiresAt` (integer timestamp nullable; null 表示「长期」)
   - `isDisabled` (integer boolean, default 0)
   - `invitedByCode` (text nullable)
   - `lastWatchedAt` (integer timestamp nullable)
   - `createdAt` (integer timestamp)
   - `updatedAt` (integer timestamp)

2. **`sessions`**
   - `id` (text PK, 随机高熵 token hash 或 token)
   - `userId` (text FK -> `users.id`)
   - `scope` (text: `'user' | 'admin'`)
   - `embyAccessToken` (text nullable)
   - `expiresAt` (integer timestamp)
   - `createdAt` (integer timestamp)

3. **`login_attempts`**
   - `key` (text PK, 格式 `scope:username_lower` 或 `scope:ip:username_lower`)
   - `failCount` (integer, default 0)
   - `lockedUntil` (integer timestamp nullable)
   - `updatedAt` (integer timestamp)
   - 规则：**连续输错 5 次锁定 15 分钟**，登录成功后清零。

4. **`invites`**
   - `code` (text PK, 格式 `XXXX-XXXX`，字符集去掉易混淆字符 `ABCDEFGHJKMNPQRSTVWXYZ23456789`)
   - `status` (text: `'active' | 'used' | 'expired' | 'revoked'`)
   - `expiresAt` (integer timestamp, 默认创建后 7 天)
   - `createdByUserId` (text nullable)
   - `usedByUserId` (text nullable)
   - `usedByName` (text nullable)
   - `usedAt` (integer timestamp nullable)
   - `createdAt` (integer timestamp)

5. **`password_reset_tokens`**
   - `token` (text PK, 随机安全 token)
   - `userId` (text FK -> `users.id`)
   - `expiresAt` (integer timestamp, 默认 24 小时有效)
   - `usedAt` (integer timestamp nullable)
   - `createdAt` (integer timestamp)

6. **`media_requests`**
   - `id` (text PK)
   - `tmdbId` (integer, not null)
   - `mediaType` (text: `'movie' | 'tv'`)
   - `title` (text, not null)
   - `originalTitle` (text nullable)
   - `year` (integer nullable)
   - `runtimeText` (text nullable, 如 `118 分钟` 或 `共 2 季`)
   - `overview` (text, default `''`)
   - `posterUrl` (text, default `''`)
   - `backdropUrl` (text nullable)
   - `totalSeasons` (integer nullable)
   - `requestedSeasonsJson` (text, default `'[]'`) — 剧集所选季数数组，如 `[1, 2]`
   - `status` (text: `'pending' | 'finding' | 'fulfilled' | 'unavailable'`)
   - `unavailableReason` (text nullable — 如 `没有资源` | `画质太差` | `还没上映`)
   - `embyItemId` (text nullable)
   - `notifiedAt` (integer timestamp nullable)
   - `createdAt` (integer timestamp)
   - `updatedAt` (integer timestamp)
   - 唯一索引：`(tmdbId, mediaType)`

7. **`media_request_votes`**
   - `id` (text PK)
   - `requestId` (text FK -> `media_requests.id`, onDelete cascade)
   - `userId` (text FK -> `users.id`)
   - `seasonsJson` (text, default `'[]'`)
   - `createdAt` (integer timestamp)
   - 唯一索引：`(requestId, userId)`

8. **`watch_logs`**（用于本地兜底与 Mock 演示数据，支持每日观影时长、7 天热门、朋友排行、个人 30 天统计）
   - `id` (text PK)
   - `userId` (text FK -> `users.id`)
   - `embyItemId` (text)
   - `tmdbId` (integer nullable)
   - `mediaType` (text: `'movie' | 'tv'`)
   - `title` (text)
   - `posterUrl` (text nullable)
   - `durationSeconds` (integer)
   - `completed` (integer boolean, default 0)
   - `watchedAt` (integer timestamp)
   - `dateKey` (text, `YYYY-MM-DD`)

9. **`emby_snapshots`**（Emby 断连降级快照）
   - `id` (text PK, 固定 `'latest'`)
   - `movieCount` (integer)
   - `seriesCount` (integer)
   - `syncedAt` (integer timestamp)
   - `payloadJson` (text) — 缓存的概览指标、任务列表、媒体库列表等

10. **`notification_logs`**（Telegram 推送审计与幂等记录）
    - `id` (text PK)
    - `requestId` (text nullable)
    - `channel` (text, `'telegram'`)
    - `eventType` (text: `'request_fulfilled' | 'request_created' | 'request_unavailable'`)
    - `status` (text: `'sent' | 'failed' | 'skipped'`)
    - `message` (text)
    - `error` (text nullable)
    - `createdAt` (integer timestamp)

---

## 4. 外部服务对接规范

### 4.1 运行模式（`.env` 驱动）
```env
PORT=3001
APP_PUBLIC_URL=http://localhost:5173
SESSION_SECRET=change-me-in-production
DATABASE_PATH=./data/liuzo.db

# Mock 模式：设为 true 或未填写 EMBY_URL / EMBY_API_KEY 时自动启用 Mock 适配器
LIUZO_MOCK_MODE=true

# Emby 配置
EMBY_URL=https://emby.example.com
EMBY_PUBLIC_URL=https://emby.example.com
EMBY_API_KEY=

# Playback Reporting 插件（默认开启，失败自动降级到本地 watch_logs）
EMBY_PLAYBACK_REPORTING_ENABLED=true

# TMDB 配置
TMDB_API_KEY=
TMDB_API_BASE_URL=https://api.themoviedb.org/3
TMDB_IMAGE_BASE_URL=https://image.tmdb.org/t/p

# Telegram Bot 推送配置
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=
TELEGRAM_API_BASE_URL=https://api.telegram.org
```

### 4.2 Emby + Playback Reporting 对接
- **登录认证**：`POST /Users/AuthenticateByName`（带 `X-Emby-Authorization` 头），校验 `User.Policy.IsAdministrator` 区分管理员。
- **邀请注册创建用户**：
  1. `POST /Users/New` `{ Name }`
  2. `POST /Users/{Id}/Password` 设置密码
  3. `POST /Users/{Id}/Policy` 设置默认媒体库权限、并发流限制（`SimultaneousStreamLimit`）与启用状态。
- **用户管理**：
  - 拉取媒体库列表：`GET /Library/VirtualFolders`
  - 更新用户策略（媒体库、并发设备数、停用/恢复 `IsDisabled`）：`POST /Users/{Id}/Policy`
  - 修改/重置密码：`POST /Users/{Id}/Password`（管理员重置传 `ResetPassword: true` 再设新密码，或直接设新密码）
- **概览与正在播放**：
  - 媒体数：`GET /Items/Counts`（`MovieCount`, `SeriesCount`）
  - 正在播放：`GET /Sessions`（过滤含 `NowPlayingItem` 的会话，提取用户名、设备名 `DeviceName`、播放方式 `PlayMethod === 'Transcode'`、进度百分比与剩余分钟数）
  - 最近入库：`GET /Users/{Id}/Items/Latest` 或 `GET /Items?SortBy=DateCreated&SortOrder=Descending`
- **Playback Reporting 插件（优先数据源）**：
  - 通过 Emby 插件接口查询统计数据：
    - `GET /user_usage_stats/PlayActivity?days=30`（或通过 `POST /user_usage_stats/SubmitCustomQuery` 查询 `PlaybackActivity` SQLite 表按天汇总时长、近 7 天热门影片、近 7 天各用户观影时长、指定用户近 30 天观影时长与最近看过）；
    - 若 Emby 未安装插件或返回 404/错误，**自动平滑降级**到 Liuzo 本地 `watch_logs`（由后台 60s 轮询 `/Sessions` 累积）。
- **任务中心**：
  - 列出任务：`GET /ScheduledTasks`（按 Category 归类到 `媒体库` / `维护`，保留进度 `CurrentProgressPercentage`、上次运行时间、耗时、结果与错误信息）
  - 运行任务：`POST /ScheduledTasks/Running/{Id}`
  - 停止任务：`DELETE /ScheduledTasks/Running/{Id}`
- **离线降级与重连**：
  - 每次成功调用 Emby 后更新 `emby_snapshots`；
  - 若 Emby 不可达/超时，管理端接口返回 `embyStatus: { connected: false, lastSyncedAt }` + 缓存快照数据，不直接 500 崩溃；
  - 管理端提供 `POST /api/admin/emby/reconnect` 触发主动重连探测（Mock 模式还提供一个演示开关，方便前端验证「Emby 连不上」完整降级 UI）。

### 4.3 TMDB 对接
- 中文搜索：`GET /search/multi?query=...&language=zh-CN`（过滤 `movie` 和 `tv`）
- 详情拉取：`GET /movie/{id}?language=zh-CN`、`GET /tv/{id}?language=zh-CN`（拿到 `number_of_seasons`、片长、简介、海报）
- 聚合状态：服务端自动将 TMDB 结果与 Emby 库存（按 ProviderIds.Tmdb 或标题+年份匹配）及 `media_requests` 表合并，计算出 5 种统一状态：`in` | `pending` | `finding` | `none` | `missing`。

### 4.4 Telegram Bot 外部推送
- 封装 `TelegramNotifier`（`POST ${TELEGRAM_API_BASE_URL}/bot${TELEGRAM_BOT_TOKEN}/sendMessage`）：
  - **求片已入库（核心）**：当自动入库扫描核销或管理员点「手动完成」时，推送入库通知（包含片名、年份、求片人列表、Emby 观看链接）。
  - **求片找不到**：管理员标记找不到及原因时，推送通知告知原因。
  - **新求片提醒（可选）**：用户发起新求片时，通知管理员有待处理求片。
  - 每次发送写入 `notification_logs`；未配置 Token/ChatID 时记为 `skipped` 并在控制台打印结构化日志（不阻断主流程）；提供管理员测试推送接口 `POST /api/admin/notifications/test`（可在验证阶段测试）。

### 4.5 后台定时任务
1. **播放会话采样器（每 60s）**：轮询 Emby `/Sessions`，更新用户 `lastWatchedAt` 并在需要时累积 `watch_logs`。
2. **求片自动入库核销（每 5 分钟）**：检查 `pending` / `finding` 状态求片是否已出现在 Emby 库中；命中则标记 `fulfilled`、记录 `embyItemId` 并触发 Telegram 入库通知。
3. **到期账号自动停用（每 15 分钟）**：检查 `expiresAt <= now` 且未停用的用户，调用 Emby 禁用账号并更新本地状态。

---

## 5. REST API 契约

所有接口统一前缀 `/api`，JSON 格式，错误响应 `{ error: { code: string, message: string } }`。

### 5.1 认证与公开接口
- `GET /api/auth/me` — 获取当前登录用户信息（含 `role: 'user' | 'admin'`、座位有效期、Emby 公共地址）
- `POST /api/auth/login` — 用户登录 `{ username, password }`（支持 5 次失败锁定 15 分钟，错误码：`INVALID_CREDENTIALS` | `LOCKED` | `ACCOUNT_DISABLED`）
- `POST /api/auth/admin/login` — 管理员登录 `{ username, password }`（额外错误码：`NOT_ADMIN`）
- `POST /api/auth/logout` — 退出登录，清除 Session Cookie
- `GET /api/invites/:code` — 校验邀请码状态（返回 `valid` 含 code & expiresAt，或 `used` / `expired` / `revoked` / `not_found`）
- `POST /api/invites/:code/register` — 邀请注册 `{ username, password }`（密码 ≥ 8 位；创建 Emby 用户 + 本地用户 + 标记邀请码已用 + 自动登录；返回 Emby 下载引导和服务器地址）
- `GET /api/auth/reset/:token` — 校验重置密码令牌是否有效（返回用户名）
- `POST /api/auth/reset/:token` — 提交新密码 `{ password }`（≥ 8 位，同步修改 Emby 密码并作废令牌）

### 5.2 用户端接口（需登录）
- `GET /api/user/home` — 返回 `{ hero, myRequests, recentAdded }`
- `GET /api/user/search?q=` — 搜索影片/剧集；`q` 为空时返回「大家想看」列表
- `GET /api/user/media/:mediaType/:tmdbId` — 影片详情（含合并后的状态 `in|pending|finding|none|missing`、想看人数、当前用户是否已投、剧集季数、找不到原因、Emby 观看链接）
- `POST /api/user/requests` — 发起求片 / 我也想看 / 再求一次 `{ tmdbId, mediaType, seasons?: number[] }`
- `DELETE /api/user/requests/:mediaType/:tmdbId` — 撤回自己的请求（若仅自己则删除请求恢复未入库，否则人数 -1）
- `GET /api/user/me` — 个人页数据 `{ user, stats: { hours30d, completedCount30d }, recentlyWatched, embyPublicUrl }`
- `POST /api/user/password` — 修改密码 `{ currentPassword, newPassword }`

### 5.3 管理端接口（需管理员登录）
- `GET /api/admin/overview` — 返回 `{ embyStatus: { connected, lastSyncedAt, source }, metrics: { movieCount, seriesCount, hours7d, pendingRequests }, nowPlaying: { lead, others }, dailyHours30d: [{ date, label, tick, hours }], hot7d: [...], friends7d: [...] }`
- `POST /api/admin/emby/reconnect` — 重新检测并恢复 Emby 连接
- `POST /api/admin/emby/mock-offline` — （仅 Mock 模式可用）切换模拟断连/在线状态，便于验收「Emby 连不上」场景
- `GET /api/admin/requests` — 返回按 `pending` / `finding` / `done` 分组的求片列表（含求片人描述、时间、影片元信息、结果）
- `PATCH /api/admin/requests/:id` — 流转求片状态：`{ action: 'start_finding' | 'mark_fulfilled' | 'mark_unavailable', reason?: string }`（`mark_fulfilled` 和 `mark_unavailable` 触发 Telegram 推送）
- `GET /api/admin/users` — 返回 `{ invites, users, availableLibraries }`
- `POST /api/admin/invites` — 生成一个新邀请码（`XXXX-XXXX`，7 天有效）
- `DELETE /api/admin/invites/:code` — 作废邀请码
- `PATCH /api/admin/users/:id` — 更新用户策略 `{ allowedLibraries?: string[], maxStreams?: number, expireOption?: 'forever' | '30d' | '90d' | '1y', isDisabled?: boolean }`
- `POST /api/admin/users/:id/reset-password` — 生成一次性密码重置链接 `{ resetUrl, token, expiresAt }`
- `GET /api/admin/tasks` — 获取分组任务列表（`媒体库` / `维护`）及 `embyStatus`
- `POST /api/admin/tasks/:id/run` — 启动指定 Emby 定时任务
- `POST /api/admin/tasks/:id/stop` — 停止指定 Emby 定时任务
- `POST /api/admin/notifications/test` — 发送一条测试 Telegram 通知并返回结果

---

## 6. 前端路由与原型还原清单

| 路由 | 页面 | 验收要点 |
|---|---|---|
| `/login` | 用户登录 | 移动全屏头图 + 底部表单 / 桌面左右分栏；密码显隐；错误提示与 5 次锁定态 |
| `/join/:code` | 邀请注册 | 有效态影票卡 + 表单 → 成功引导页（复制地址 + 下载客户端 + 先去逛逛）；无效/已用态展示聚光灯空座椅 |
| `/reset/:token` | 重置密码 | 与暗场影院风格一致的新密码设置页，支持无效/过期令牌提示 |
| `/admin/login` | 后台登录 | ≥1120px 显示放映机光束与旋转胶片盘 SVG；错误/非管理员/锁定提示；底部跳转用户登录 |
| `/` | 用户首页 | 移动底部悬浮胶囊导航 / 桌面顶部胶囊导航 + 头像；Hero 刚刚入库 + 我的请求 + 最近入库 |
| `/search` | 求片搜索 | 实时搜索；无关键词展示「大家想看」；无结果空状态；卡片展示状态色与想看人数 |
| `/media/:type/:id` | 影片详情 | 移动端顶部返回圆钮 + 底部固定操作栏；桌面端背景高斯模糊氛围图 + 左右双栏；剧集季数多选胶囊；5 种状态按钮完整流转 |
| `/me` | 我的 | 座位有效期 + 30 天时长/看完部数大号轻字重数字 + 最近看过 + 账号卡片（复制地址、展开修改密码、退出） |
| `/admin` | 管理概览 | 顶部 4 项胶囊导航（求片带待处理角标）+ Emby 状态点；正在播放大舞台（空场插画）；4 指标；**Recharts AreaChart**（hover 提示 + 切换表格视图）；近 7 天热门；朋友们近 7 天进度条；Emby 断连横幅与重连 |
| `/admin/requests` | 求片处理 | 三列看板；开始找、复制片名（`片名 年份`）、找不到 3 个原因胶囊、手动完成 |
| `/admin/users` | 用户与邀请 | 「留一个座」生成影票 + 复制链接 + 作废；用户表 + **shadcn Sheet** 右侧抽屉（媒体库多选、并发数、有效期、重置密码复制链接、停用/恢复） |
| `/admin/tasks` | 任务中心 | 分组表格；运行/停止；实时进度条轮询；失败标红；Emby 断连时按钮禁用 |

---

## 7. Mock 模式默认演示账号与种子数据

Mock 模式启动时自动初始化 SQLite（若为空），内置原型同款数据：
- **演示普通用户**：用户名 `小林`（或 `xiaolin`），密码 `liuzo-demo`
- **演示管理员**：用户名 `admin`，密码 `liuzo-demo`
- **演示邀请码**：
  - `7K4Q-M2XD`（有效，7 天后过期）
  - `P9WE-3HTN`（已被 `十一` 使用）
  - `V5RB-8CJA`（已过期）
- **10 部演示影片**：`慢船`、`第七月台`、`山的另一侧`、`花房夏天`、`白塔来信`、`玻璃海岸`、`零点列车`、`风车镇`、`旧城雨季`、`夜航灯`（覆盖全部 5 种状态与剧集多季）
- **10 位亲友用户、30 天观影时长曲线、2 条正在播放会话、7 项 Emby 定时任务**（与原型文案和数值高度一致）。
