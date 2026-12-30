# Liuzo（留座）

面向亲友自建 **Emby** 影院的求片、邀请入座与后台管理平台，采用「暗场影院」视觉风格，支持移动端与桌面端自适应。

---

## 核心功能

### 用户端
- **首页发现**：刚刚入库主推 Hero、我的请求进度、最近入库影片。
- **求片搜索**：对接 TMDB 中文搜索，自动合并 Emby 现有库存与求片单状态（`已入库` / `未入库` / `等待处理` / `正在找` / `找不到`）。
- **影片详情与选季**：剧集支持多选季数求片；支持「我也想看」加票、撤回请求、找不到后重新求片，已入库影片一键跳转 Emby 观看。
- **个人中心**：座位有效期、近 30 天观影时长与看完部数、最近看过、一键复制 Emby 服务器地址、修改密码（同步更新 Emby 账号密码）。

### 邀请入座与账号安全
- **影票式邀请注册（`/join/:code`）**：使用管理员生成的 `XXXX-XXXX` 邀请码自助创建 Emby 账号，注册完成后提供客户端下载与服务器地址引导；已用/过期/作废自动展示失效页。
- **一次性重置密码（`/reset/:token`）**：管理员在后台一键生成重置链接，用户自助设置新密码并同步至 Emby。
- **防爆破锁定**：用户登录与后台登录均直连 Emby 校验，连续输错 5 次自动锁定 15 分钟；后台登录额外校验 Emby 管理员权限。

### 管理后台（`/admin`）
- **影院概览**：实时正在播放舞台（含转码与剩余时长，空场展示聚光灯空座椅插画）、电影/剧集/近 7 天时长/待处理求片指标、近 30 天观影时长趋势图（Recharts 折线面积图与表格视图一键切换）、近 7 天热门影片、朋友们近 7 天观影榜。
- **Emby 离线降级**：Emby 不可达时自动展示最近一次缓存快照与同步时间，禁用任务操作，并提供一键「重新连接」。
- **求片看板**：`待处理` / `正在找` / `已完成` 三列流转，支持一键复制「片名 年份」、选择找不到原因、自动扫描入库核销与手动完成。
- **用户与邀请管理**：一键生成/作废邀请码影票；右侧抽屉管理每位用户的媒体库访问权限、同时播放设备数（1–3 台）、有效期、重置密码及停用/恢复账号。
- **任务中心**：按「媒体库 / 维护」分组查看并运行/停止 Emby 定时任务，实时轮询任务进度。

### 外部服务对接
- **Emby + Playback Reporting**：优先读取 Emby **Playback Reporting** 插件统计接口，未安装或不可用时自动降级到本地 `watch_logs` 会话轮询累计。
- **TMDB**：提供中英文片名搜索、影片/剧集元数据与剧集季数。
- **Telegram Bot 推送**：求片已入库、标记找不到或收到新求片时自动推送通知，并记录推送审计日志。

---

## 技术栈

| 层级 | 选型 | 说明 |
|---|---|---|
| 前端 | React 19 + Vite + TypeScript | React Router + TanStack Query，桌面与移动端自适应 |
| 样式与组件 | Tailwind CSS v4 + shadcn/ui | 暗场影院 Design Tokens，复刻玻璃卡片、影票缺口与抽屉交互 |
| 图表 | Recharts | 近 30 天每日观影时长折线面积图 |
| 后端 | Fastify v5 + TypeScript + Zod | 代理聚合 Emby / TMDB / Telegram，生产环境直接托管前端静态资源 |
| 数据库 | SQLite + Drizzle ORM (`@libsql/client`) | 单文件零依赖数据库（`data/liuzo.db`），启动自动迁移 |

---

## 快速开始

### 环境要求
- Node.js `>= 26`
- pnpm `>= 10`（推荐使用仓库声明的 `pnpm@12`）

### 1. 安装依赖

```bash
pnpm install
```

### 2. Mock 模式直接体验（无需 Emby / TMDB Key）

未配置 `.env` 或保持 `LIUZO_MOCK_MODE=true` 时，服务会自动初始化内置演示数据：

```bash
# 方式一：开发模式（前端 Vite :5173 + 后端 Fastify :3001）
pnpm dev

# 方式二：构建后单进程启动（默认 http://localhost:3001）
pnpm build
pnpm start
```

Mock 模式内置演示账号与入口：
- **用户端登录**：`/login` — 用户名 `小林`，密码 `liuzo-demo`
- **管理端登录**：`/admin/login` — 用户名 `admin`，密码 `liuzo-demo`（双击右上角「Emby 已连接」可模拟断连降级）
- **有效邀请码**：`/join/7K4Q-M2XD`
- **失效邀请码**：`/join/P9WE-3HTN`

### 3. 接入真实 Emby / TMDB / Telegram

复制环境变量模板并填写配置：

```bash
cp .env.example .env
```

将 `LIUZO_MOCK_MODE` 设为 `false`，填入你的 Emby、TMDB 与 Telegram 配置后重启服务：

```bash
pnpm build
pnpm start
```

---

## 环境变量说明

| 变量名 | 必填 | 默认值 | 说明 |
|---|---|---|---|
| `PORT` | 否 | `3001` | Fastify 服务监听端口 |
| `APP_PUBLIC_URL` | 否 | `http://localhost:5173` | 站点对外访问地址（用于生成邀请链接、重置链接与 CORS） |
| `SESSION_SECRET` | 建议 | 随机生成 | Session 签名密钥，生产环境请固定配置 |
| `DATABASE_PATH` | 否 | `./data/liuzo.db` | SQLite 数据库文件路径 |
| `LIUZO_MOCK_MODE` | 否 | `true`（缺 Emby 配置时自动启用） | 设为 `false` 启用真实 Emby / TMDB 对接 |
| `EMBY_URL` | 真实模式必填 | — | Emby 服务端地址（后端请求用） |
| `EMBY_PUBLIC_URL` | 否 | 同 `EMBY_URL` | 展示给用户的 Emby 外网访问地址 |
| `EMBY_API_KEY` | 真实模式必填 | — | Emby 管理员 API Key |
| `EMBY_PLAYBACK_REPORTING_ENABLED` | 否 | `true` | 是否优先使用 Emby Playback Reporting 插件统计 |
| `TMDB_API_KEY` | 真实模式必填 | — | TMDB API Key（v3） |
| `TMDB_API_BASE_URL` | 否 | `https://api.themoviedb.org/3` | TMDB API 地址（可配置反代） |
| `TMDB_IMAGE_BASE_URL` | 否 | `https://image.tmdb.org/t/p` | TMDB 图片地址（可配置反代） |
| `TELEGRAM_BOT_TOKEN` | 否 | — | Telegram Bot Token（留空则跳过推送） |
| `TELEGRAM_CHAT_ID` | 否 | — | Telegram 接收通知的群组或个人 Chat ID |
| `TELEGRAM_API_BASE_URL` | 否 | `https://api.telegram.org` | Telegram Bot API 地址（可配置反代） |

---

## 目录结构

```text
liuzo/
├── apps/
│   ├── server/       # Fastify 后端、Drizzle SQLite、Emby/TMDB/Telegram 适配与定时任务
│   └── web/          # React + Vite + Tailwind + shadcn/ui + Recharts 前端
├── packages/
│   └── shared/       # 前后端共享 Zod Schema 与 TypeScript 类型
├── docs/
│   ├── SPEC.md       # 完整需求、架构与 API 规格文档
│   └── prototype-assets/
├── .env.example
└── package.json
```

---

## 常用命令

```bash
pnpm dev        # 启动前后端开发服务
pnpm build      # 构建 shared、web 与 server
pnpm start      # 单进程运行生产构建（Fastify 托管 API 与静态页）
pnpm typecheck  # 全仓 TypeScript 类型检查
pnpm test       # 运行后端 Vitest 集成测试与前端冒烟测试
```

更多架构与接口细节可查看 [docs/SPEC.md](docs/SPEC.md)。
