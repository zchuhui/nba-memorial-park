# NBA 球星纪念公园：完整可执行技术方案

版本：v1.0  
日期：2026-08-21  
目标：以 Web 为第一平台，使用 Three.js 构建可持续扩建的沉浸式篮球球星纪念公园；首个可发布垂直切片为“中央公园入口 + 科比主题纪念馆”。

> 本方案负责把产品概念落到工程、内容和资产生产流程。正式上线前，球星姓名、肖像、雕塑、联盟及球队标识、比赛影像、采访、音乐等素材必须通过权利审核。技术开发阶段可使用已经授权的素材或明确标记的占位内容。

## 1. 结论与关键决策

项目可行，但不能把“超级大”理解成一次性加载一张无限大的 Three.js 地图。正确实现方式是：

- 中央公园作为开放式 Hub，球星展馆作为独立 Zone。
- Zone 使用独立局部坐标原点，1 个 Three.js 单位等于 1 米。
- 通过入口、门厅、电梯或艺术化过场在 Zone 间切换，同时预加载下一场景。
- 运行时只保留“当前 Zone + 必要的邻接资源”，退出后显式释放 GPU 资源。
- 先交付单人参观体验；多人同游、VR 和用户生成内容作为独立后续阶段。
- WebGL2 是 v1 兼容基线；WebGPU 作为实验开关，不作为首发硬依赖。
- 3D 内容与程序解耦：展馆由 manifest 和内容 API 驱动，新增球星不复制整套业务代码。

### 1.1 首发产品边界

| 项目 | v1 范围 |
|---|---|
| 平台 | 桌面 Chrome/Edge/Safari、主流 Android Chrome、iOS Safari |
| 核心体验 | 第一人称漫游、自动导览、展品交互、空间音频、字幕、纪念留言 |
| 世界范围 | 公园入口、雕塑大道样板段、科比馆外广场、3 个室内展厅、纪念空间 |
| 内容语言 | 简体中文优先，数据结构支持 `zh-CN` / `en-US` |
| 登录 | 参观不要求登录；收藏、跨设备进度、留言可要求登录 |
| 首发并发 | 静态资源由 CDN 水平扩展；API 按 1,000 同时在线用户设计 |
| 暂不包含 | 开放世界车辆、自由建造、实时万人同屏、VR 首发、链上资产、付费商城 |

### 1.2 成功指标

- 新用户能够在 30 秒内理解移动和交互方式。
- 70% 以上进入展馆的用户完成至少一个 5～8 分钟叙事章节。
- 桌面中档设备稳定 60 FPS；移动中档设备稳定 30 FPS。
- Zone 切换 95 分位不超过 3 秒；加载期间有连续的叙事过渡而非黑屏。
- 20 次往返切换 Zone 后，GPU 资源数量和内存不持续增长。
- 所有公开内容都有可追踪的来源、权利状态、有效期和审核记录。

## 2. 总体架构

```mermaid
flowchart LR
    U[游客浏览器] --> CDN[CDN / 静态站点]
    CDN --> W[React + Three.js Web 客户端]
    W --> OBJ[对象存储 / 3D 音视频资源]
    W --> API[内容与用户 API]
    API --> PG[(PostgreSQL)]
    API --> REDIS[(Redis: 限流/任务/缓存)]
    ADMIN[内容管理后台] --> API
    WORKER[媒体处理与发布 Worker] --> OBJ
    WORKER --> PG
    W --> OBS[错误、性能与产品分析]
```

### 2.1 运行时分层

```text
App Shell
├─ 2D UI：启动页、地图、字幕、设置、无障碍、内容卡片
├─ World Engine
│  ├─ Scene Router：Zone 进入、退出、过场和恢复点
│  ├─ Streaming Manager：资源优先级、缓存、取消、释放
│  ├─ Player Controller：键鼠、触屏、碰撞、导航
│  ├─ Interaction System：射线、触发器、展品状态机
│  ├─ Audio Director：环境声、空间声、旁白、混音和字幕同步
│  ├─ Quality Manager：设备分级、分辨率、LOD、阴影和特效
│  └─ Telemetry：FPS、加载、错误、旅程事件
└─ Content SDK：manifest、球星资料、荣誉、故事、媒体与发布版本
```

## 3. 技术栈与版本基线

版本在 2026-08-21 通过 npm registry 核对。项目必须提交 lockfile；升级依赖时单独建升级任务，不允许 CI 自动漂移。

| 层 | 选择 | 基线版本 / 说明 |
|---|---|---|
| 运行环境 | Node.js | 24.x LTS；Vite 8 要求 Node `^20.19.0 || >=22.12.0` |
| 包管理 | pnpm | 11.22.0，workspace monorepo |
| Web | React + TypeScript + Vite | React 19.2.8、TypeScript 7.0.2、Vite 8.2.2 |
| 3D | three | 0.185.1 |
| React 3D | `@react-three/fiber` | 9.7.0 |
| 3D 工具组件 | `@react-three/drei` | 10.7.8；只按需引入 |
| 碰撞/触发器 | `@react-three/rapier` | 2.2.0；只承担玩家胶囊体、传感器和少量交互物理 |
| 状态 | Zustand | 5.0.15；运行时状态与内容缓存分离 |
| 合同校验 | Zod | 4.4.3；客户端、API、内容构建共用 schema |
| API | Fastify | 5.12.1 |
| 数据 | PostgreSQL + Drizzle ORM | Drizzle 0.45.2；对象资源不写入数据库 |
| 测试 | Vitest + Playwright | Vitest 4.1.11、Playwright 1.62.1 |
| 3D 优化 | glTF Transform CLI | 4.4.2 |
| 资源格式 | glTF/GLB + KTX2 | Meshopt 几何压缩；KTX2 GPU 纹理压缩 |
| 监控 | OpenTelemetry + 前端错误平台 | 供应商可替换；事件合同由本项目定义 |

### 3.1 渲染器选择

- v1 使用 R3F 默认 WebGL2 渲染路径，保证桌面和移动兼容性。
- 材质优先 `MeshStandardMaterial` / `MeshPhysicalMaterial`，限制自定义 Shader 数量。
- 只保留轻量级色调映射、Bloom 和色彩校正；景深、运动模糊默认关闭。
- WebGPU 进入独立实验分支，只有在设备覆盖率、视觉回归和性能数据全部通过后才提升为默认。
- 不使用超大远近平面和 logarithmic depth buffer 掩盖世界设计问题；每个 Zone 使用局部原点与合理的相机裁剪范围。

## 4. 仓库结构

```text
nba-memorial-park/
├─ apps/
│  ├─ web/                    # 游客端 React/R3F 应用
│  ├─ api/                    # Fastify 内容、用户与留言 API
│  └─ admin/                  # 内容审核与发布后台
├─ packages/
│  ├─ contracts/              # Zod schema、API DTO、事件合同
│  ├─ world-engine/           # SceneRouter、Streaming、交互、质量管理
│  ├─ content-sdk/            # 内容请求、缓存、locale 与版本处理
│  ├─ ui/                     # 2D UI、字幕、设置、无障碍组件
│  └─ config/                 # ESLint、TSConfig、Vitest 共用配置
├─ assets/
│  ├─ source/                 # Blender、原始音频、原始贴图；不部署
│  ├─ staging/                # 导出待检查文件
│  └─ manifests/              # Zone 与展品清单源文件
├─ tools/
│  ├─ optimize-assets.mjs
│  ├─ validate-assets.mjs
│  ├─ build-manifests.mjs
│  └─ check-budgets.mjs
├─ infra/
│  ├─ docker/
│  ├─ migrations/
│  └─ deploy/
├─ docs/
│  ├─ art-bible.md
│  ├─ content-rights.md
│  ├─ zone-authoring.md
│  └─ runbooks/
├─ pnpm-workspace.yaml
└─ package.json
```

## 5. 世界和 Zone 设计

### 5.1 首个世界拓扑

```text
park-entry
  └─ legends-avenue-a
       └─ kobe-plaza
            └─ kobe-lobby
                 ├─ kobe-timeline
                 ├─ kobe-five-championships
                 └─ kobe-memorial-room
```

每个 Zone 必须定义：

- `id`、版本、局部边界、出生点和安全重生点。
- 导航表面、不可通行体积、交互触发器和邻接出口。
- `critical`、`near`、`optional` 三个资源包。
- 桌面/移动 LOD、纹理上限、音频和视频变体。
- 环境光、雾、后处理、混音快照和字幕轨。
- 展品摆位使用稳定 `placementId`，内容更新不能改变其语义。

### 5.2 Manifest 示例

```json
{
  "schemaVersion": 1,
  "worldVersion": "2026.08.1",
  "zone": {
    "id": "kobe-five-championships",
    "spawn": [0, 0, 8],
    "bounds": { "min": [-45, -3, -60], "max": [45, 25, 60] },
    "bundles": [
      { "id": "shell", "priority": "critical", "url": "/assets/sha256/shell.glb" },
      { "id": "exhibits", "priority": "near", "url": "/assets/sha256/exhibits.glb" },
      { "id": "crowd", "priority": "optional", "url": "/assets/sha256/crowd.glb" }
    ],
    "exits": [
      { "to": "kobe-memorial-room", "trigger": "exit-memorial", "prefetchAt": 12 }
    ],
    "qualityProfiles": {
      "mobile": { "maxLod": 1, "shadow": "baked", "pixelRatioMax": 1.25 },
      "desktop": { "maxLod": 2, "shadow": "mixed", "pixelRatioMax": 1.75 }
    }
  }
}
```

### 5.3 Zone 生命周期

1. 请求 manifest，Zod 校验 schema 与版本。
2. 加载低成本过场和 `critical` 包。
3. 预编译 Shader，准备碰撞体和首段音频。
4. 达到最低可玩条件后进入 Zone，不等待全部可选资源。
5. 相机朝向和距离驱动 `near` / `optional` 加载。
6. 离开时停止音频、取消未完成请求、减少资源引用。
7. 引用为零的 geometry、material、texture、render target 和 decoder 资源显式 `dispose()`。
8. 记录退出后的 `renderer.info`，开发环境发现持续增长立即报警。

## 6. 核心系统设计

### 6.1 玩家与导航

- 桌面：WASD + 鼠标观察，E/单击交互，Esc 退出指针锁定。
- 移动：左侧虚拟摇杆，右侧拖动观察，中央上下文交互按钮。
- 无障碍：点击目的地自动行走、完整自动导览、键盘可操作展品列表。
- 玩家使用胶囊碰撞体；建筑使用简化静态 collider，禁止直接使用渲染高模做碰撞。
- 楼梯尽量使用坡面 collider；电梯和长距离通道使用受控过场。
- 掉出世界、加载失败或卡死时回到最近安全点。

### 6.2 交互模型

所有展品使用统一状态机：

```text
idle -> focus -> prompt -> active -> completed
                  |          |
                  └ cancel <-┘
```

交互组件只发送语义事件，例如 `exhibit.opened`、`story.completed`，不直接写业务 API。展品类型首版限定为：

- 静态陈列：雕塑、奖杯、球鞋、球衣或授权替代品。
- 时间线节点：图文、短音频、短视频。
- 空间叙事：灯光、投影、粒子、旁白的有序编排。
- 纪念交互：献花、点灯、留言；必须经过节流和审核。
- 导览节点：相机、字幕和声音按时间线执行，可随时暂停或退出。

### 6.3 音频系统

- 首次进入时显示“开启声音”按钮；浏览器用户手势后才创建或恢复 AudioContext。
- 声音分为 `music`、`narration`、`ambient`、`sfx` 四条总线，分别控制音量。
- 旁白出现时音乐自动 ducking；字幕由同一时间轴数据驱动，不能手工另维护一份时间。
- 空间音频只用于明确声源；背景音乐保持非空间或弱空间化，避免移动端过度计算。
- 音频提供 AAC/MP3 兼容版本和可选 Opus 版本；长音频按章节切片并渐进加载。
- 全部音乐、录音和采访都必须绑定 `rightsRecordId`。

### 6.4 质量自动调节

首次启动执行 3～5 秒轻量设备探测，结合实时帧率选择质量档：

| 项目 | Low / Mobile | Medium | High |
|---|---:|---:|---:|
| 最大 pixel ratio | 1.0～1.25 | 1.5 | 1.75 |
| 阴影 | 烘焙 | 单主光动态阴影 | 单主光高分辨率阴影 |
| 反射 | 静态 cubemap | 局部 probe | 少量实时更新 |
| 人群 | 8～15 | 25 | 40 |
| 粒子 | 25% | 60% | 100% |
| 可见 LOD | LOD0/1 | LOD0/1/2 | LOD0/1/2 |

持续 5 秒低于目标 FPS 时降一级；持续 20 秒明显高于目标才允许升一级，避免来回抖动。用户手动选择优先于自动选择。

## 7. 内容与数据模型

### 7.1 核心实体

| 实体 | 关键字段 |
|---|---|
| `athletes` | `id`, `slug`, `display_name`, `bio`, `status` |
| `venues` | `id`, `athlete_id`, `slug`, `theme`, `published_version` |
| `zones` | `id`, `venue_id`, `manifest_url`, `version`, `status` |
| `accolades` | `id`, `athlete_id`, `type`, `year`, `title`, `source_id` |
| `stories` | `id`, `athlete_id`, `chapter`, `locale`, `body`, `source_id` |
| `exhibits` | `id`, `type`, `title`, `story_id`, `interaction_config` |
| `placements` | `id`, `zone_id`, `exhibit_id`, `transform`, `trigger_config` |
| `media_assets` | `id`, `kind`, `variants`, `duration`, `checksum`, `rights_record_id` |
| `rights_records` | `id`, `owner`, `territory`, `usage`, `valid_from`, `valid_to`, `evidence_url`, `status` |
| `releases` | `id`, `version`, `status`, `published_at`, `rollback_of` |
| `fan_tributes` | `id`, `user_id`, `athlete_id`, `body`, `moderation_status` |
| `progress` | `user_id`, `story_id`, `checkpoint`, `updated_at` |

### 7.2 内容发布规则

- 内容有 `draft -> review -> approved -> published -> archived` 状态。
- 公开 API 只读取已发布 release，不查询正在编辑的数据。
- 每次发布生成不可变 manifest 与带内容哈希的资源 URL。
- 发布必须原子切换 release 指针；回滚只需切回前一个已验证版本。
- `rights_records.status != approved` 或已过期的媒体不能进入构建结果。
- 所有事实性荣誉和生涯数据至少保存一个来源 URL 和审核人。
- 删除内容优先归档；已经被 release 引用的记录不物理删除。

### 7.3 API 合同

```text
GET  /v1/world/manifest?locale=zh-CN
GET  /v1/zones/:zoneId/manifest?profile=mobile
GET  /v1/athletes/:slug?locale=zh-CN
GET  /v1/exhibits/:id?locale=zh-CN
GET  /v1/releases/current
POST /v1/sessions/anonymous
PUT  /v1/progress/:storyId
POST /v1/tributes
POST /v1/telemetry/batch
```

- 公共 GET 使用 ETag、CDN `stale-while-revalidate` 和版本化 URL。
- 写接口要求 CSRF/Origin 校验、速率限制、体积限制和结构校验。
- 留言默认不可立即公开，先进入自动过滤和人工审核队列。
- API 返回 `requestId`；错误格式固定为 `{ code, message, requestId, details? }`。

## 8. 3D 与媒体资产生产流水线

### 8.1 Blender 规范

- 单位：Metric，1 unit = 1 meter；应用 transform 后导出。
- 轴向：Y up 的 glTF 导出结果；模型命名使用 `zone_object_variant`。
- 建筑、碰撞体、灯光代理、交互点分别放入明确 collection。
- 复杂模型提供三档 LOD；LOD 不只减面，也应减少材质数量。
- 重复树木、座椅、灯具和人群使用共享 mesh / GPU instancing。
- 静态建筑光照优先烘焙；动态阴影只覆盖玩家附近和核心展品。
- 透明材质严格控制，植物优先 alpha test，避免大面积 alpha blend。
- 贴图采用 PBR：BaseColor、Normal、ORM；移动端单张不超过 2K，英雄展品桌面可 4K。
- 雕塑高模只用于烘焙法线；运行时使用重拓扑模型。

### 8.2 自动优化命令

```powershell
# 检查原始导出
pnpm dlx @gltf-transform/cli@4.4.2 inspect assets/staging/kobe-hall.glb

# Meshopt + KTX2 + 2K 纹理上限；动画或依赖节点层级的模型要禁用 flatten/join
pnpm dlx @gltf-transform/cli@4.4.2 optimize `
  assets/staging/kobe-hall.glb `
  apps/web/public/assets/kobe-hall.glb `
  --compress meshopt `
  --texture-compress ktx2 `
  --texture-size 2048

# 项目脚本执行 glTF Validator、命名、预算、manifest 引用和哈希检查
pnpm assets:validate
pnpm assets:budget
```

注意：`optimize` 会主动 flatten、join 和 simplify。带骨骼、动画、动态开关部件或依赖节点名称的资产，必须在 `optimize-assets.mjs` 中使用专用 preset，关闭对应步骤并做视觉回归，不能直接套用静态建筑命令。

### 8.3 资产预算

| 指标 | 移动 Zone | 桌面 Zone |
|---|---:|---:|
| 首次可玩 critical 下载 | ≤ 4 MB | ≤ 6 MB |
| 单 Zone 完整下载 | ≤ 18 MB | ≤ 35 MB |
| 同屏三角形 | ≤ 500k | ≤ 1.5M |
| Draw calls | ≤ 180 | ≤ 350 |
| 活跃纹理 GPU 估算 | ≤ 192 MB | ≤ 512 MB |
| 动态投影光源 | 0～1 | ≤ 1 |
| 同时播放视频 | ≤ 1 | ≤ 2 |
| 同时空间声源 | ≤ 8 | ≤ 16 |

预算脚本失败即阻止发布。确需超标必须有记录：原因、目标设备实测、批准人和回退方案。

## 9. 科比主题馆垂直切片

### 9.1 体验脚本

1. **外广场（1 分钟）**：水面、建筑和雕塑建立纪念氛围；用户主动开启声音。
2. **门厅（1 分钟）**：极短操作教学，选择自由漫游或自动导览。
3. **生涯时间长廊（3 分钟）**：5 个可交互章节，图文、旁白、环境变化同步。
4. **五冠荣誉厅（2 分钟）**：五束光柱对应五个章节，完成交互后开启下一空间。
5. **精神与故事空间（2 分钟）**：训练、伤病、坚持和创作等已授权叙事。
6. **纪念空间（1 分钟）**：低刺激、无强制音乐；允许点灯、献花或提交审核留言。

### 9.2 第一版最小内容清单

- 1 个外广场建筑包、1 尊已授权或占位雕塑、3 个室内建筑包。
- 3 档建筑 LOD、2 档展品 LOD、移动/桌面纹理变体。
- 10～15 个展品、5 个时间线节点、5 个荣誉节点。
- 8～12 分钟旁白，全部带字幕和文字稿。
- 3 条环境声、1 条主题音乐替代轨、10 个以内交互音效。
- 1 套自动导览时间线、1 套自由漫游触发器。
- 5 个恢复点；刷新或异常退出后可从最近章节继续。

## 10. 性能、兼容与降级

### 10.1 性能验收

- 桌面基准：1920×1080、中档独显或近三年 Apple Silicon，p95 帧耗时 ≤ 16.7 ms。
- 移动基准：近三年中档 iOS/Android，p95 帧耗时 ≤ 33.3 ms。
- 首次可操作：10 Mbps、冷缓存条件下 ≤ 6 秒；第一个可见反馈 ≤ 1 秒。
- Zone 切换：预加载命中时 p95 ≤ 3 秒；未命中时显示带进度的可取消过场。
- 运行 30 分钟无崩溃；20 次 Zone 切换后活跃 geometry/texture 不持续增加。
- 资源加载失败会重试一次，并用占位展品或 2D 内容继续流程。

### 10.2 兼容矩阵

- Windows：Chrome、Edge 最新两个大版本。
- macOS：Safari 和 Chrome 最新两个大版本。
- iOS：Safari 当前及前一个主要版本。
- Android：Chrome 当前及前两个主要版本。
- WebGL2 不可用、设备过热或连续崩溃：自动进入 2D 导览模式，仍可阅读故事、播放授权音频和留言。

### 10.3 缓存与加载

- App shell 使用 hashed chunks；世界 manifest 使用短缓存和 ETag。
- GLB、KTX2、音视频使用内容哈希 URL 和一年 immutable 缓存。
- Service Worker 只缓存完成下载且通过校验的资源；版本切换时逐步清理旧缓存。
- 使用 `AbortController` 取消离开 Zone 后的请求。
- 进入门厅时预取下一个展厅 critical 包；用户停留时通过 idle callback 加载 optional 包。
- Shader 通过 `compileAsync` 预热，避免展品出现时卡顿。

## 11. 无障碍与舒适性

- 2D UI 目标为 WCAG 2.2 AA。
- 所有 3D 交互都有可键盘访问的 2D 等价入口。
- 自动导览支持暂停、跳过、返回和调整速度。
- 旁白全部提供字幕与可阅读文字稿；重要声音事件提供视觉提示。
- 提供减少运动选项：关闭镜头晃动、动态景深、快速转向和强粒子。
- 提供视角灵敏度、反转 Y 轴、FOV、字幕大小、对比度和总线音量设置。
- 不以颜色作为唯一信息；避免高频闪烁；纪念空间默认低刺激。
- 指针锁定不是完成体验的必要条件。

## 12. 安全、隐私和内容权利

### 12.1 安全

- CSP 限制脚本、媒体、Frame 和连接来源；生产环境禁用内联动态脚本。
- 上传使用短时签名 URL，服务端再次检查 MIME、大小和恶意内容。
- 留言和昵称进行输出编码、敏感内容审核、速率限制和滥用封禁。
- Session Cookie 使用 `HttpOnly`、`Secure`、`SameSite=Lax`；匿名访问不创建不必要的长期身份。
- 管理后台强制 MFA、RBAC 和审计日志。
- 依赖扫描、容器扫描与 secret scanning 纳入 CI；密钥只放托管 Secret 服务。

### 12.2 隐私

- 默认只采集聚合性能和旅程事件，不记录完整移动轨迹。
- IP 只用于短期安全限流，不作为长期分析维度。
- 分析事件不携带留言正文、邮箱或访问令牌。
- 提供分析退出开关和数据删除入口。

### 12.3 权利闸门

以下任一项未通过，发布流水线必须失败：

- 肖像、姓名和雕塑使用范围未批准。
- NBA、球队、球衣、Logo 或商业外观未授权。
- 照片、比赛画面、解说、采访、音乐或字体缺少许可。
- 授权地域、渠道或有效期与本次发布不匹配。
- 事实性内容没有来源或内容审核记录。

## 13. 测试与持续交付

### 13.1 测试分层

| 类型 | 内容 |
|---|---|
| 单元测试 | 状态机、质量档、manifest 解析、locale、预算计算 |
| 合同测试 | API 与 Zod schema、release 兼容、错误格式 |
| 资产测试 | glTF Validator、贴图尺寸、三角形、材质、节点命名、缺失引用 |
| 视觉回归 | 固定随机种子、固定相机、固定时间的关键场景截图 |
| E2E | 首次进入、启用声音、完成展品、Zone 切换、恢复进度、降级模式 |
| 性能测试 | 冷缓存、弱网、移动热降频、长时间游览、反复切换 Zone |
| API 压测 | manifest、进度保存、留言限流和审核队列 |
| 内容验收 | 来源、字幕、错别字、时间线、权利和发布日期 |

### 13.2 CI 阶段

```text
install
 -> lint + typecheck
 -> unit + contract
 -> build web/api/admin
 -> asset validate + asset budget
 -> Playwright smoke + deterministic screenshots
 -> deploy preview
 -> 人工视觉/内容/权利审核
 -> staging performance gate
 -> 原子发布 release
 -> smoke test
```

生产发布保留上一版本 manifest 指针。若 5 分钟内出现资源失败率、崩溃率或 API 错误率越线，自动切回上一 release。

## 14. 环境与部署

### 14.1 环境

| 环境 | 用途 | 数据/资源 |
|---|---|---|
| local | 开发 | 本地 API、占位资源、seed 数据 |
| preview | 每个 PR | 临时前端、共享脱敏 API、独立 release |
| staging | 性能和内容验收 | 生产同规格、仅审核用户可访问 |
| production | 公开访问 | 正式授权内容、CDN、审计与监控 |

### 14.2 最小基础设施

- 静态 Web：对象存储 + 全球 CDN。
- 3D/媒体：独立资源 bucket + CDN，跨域白名单只允许正式域名。
- API/Admin/Worker：容器化部署，至少两个 API 实例。
- PostgreSQL：托管高可用，启用时间点恢复。
- Redis：限流、幂等、审核/媒体任务队列；不作为权威数据源。
- 监控：前端崩溃、API 延迟、CDN 命中率、资源错误、FPS 和 Zone 加载指标。

### 14.3 必须监控的产品指标

```text
session.started
audio.enabled
zone.entered / zone.ready / zone.failed
exhibit.focused / exhibit.completed
story.started / story.completed
tour.started / tour.abandoned
quality.changed
fallback.2d_entered
tribute.submitted
```

每个性能事件附带匿名 session、设备质量档、Zone、release 版本和耗时；不得附带内容正文或身份信息。

## 15. 开发阶段、团队与工期

### 15.1 建议团队

- 1 名产品/制作人。
- 1 名技术负责人，兼 Three.js 架构。
- 2 名前端/3D Web 工程师。
- 2 名 3D 场景/技术美术。
- 1 名内容策划/研究员。
- 0.5 名声音设计、0.5 名 QA、0.5 名后端/DevOps，可由团队成员兼任。
- 法务/版权审核按里程碑参与。

### 15.2 里程碑

| 阶段 | 时长 | 产物 | 退出条件 |
|---|---:|---|---|
| P0 预制作 | 2 周 | 权利清单、艺术规范、体验脚本、设备矩阵 | 范围和授权路径明确 |
| P1 技术样板 | 2 周 | 玩家控制、Zone 切换、加载器、低模场景 | 弱网和移动设备跑通 |
| P2 垂直切片 | 6 周 | 外广场 + 3 展厅 + 音频叙事 | 完整 8～12 分钟流程通过内部验收 |
| P3 内容与优化 | 3 周 | 正式资产、字幕、无障碍、性能优化 | 资产和性能预算全部通过 |
| P4 封闭测试 | 2 周 | 兼容修复、分析、审核后台、回滚 | 无 P1 缺陷，P2 有负责人和期限 |
| P5 首发 | 1 周 | 生产发布、监控、值守和复盘 | 发布清单签字完成 |

首个高质量垂直切片约 16 周。完成模板后，新增同等规模球星馆预计 6～10 周，其中绝大多数工时在授权、内容、建筑与展品资产，而不是引擎代码。

### 15.3 多人和 VR 后续阶段

多人同游需单独增加：房间服务、位置快照、插值、头像、语音/文字安全、举报和未成年人保护。建议限制为每房间 20～40 人，服务端只同步玩家与轻交互状态，世界资产仍由 CDN 提供。

WebXR 需单独完成 72/90 FPS 预算、传送移动、晕动症控制、控制器交互和头显兼容测试。未达到稳定 Web 版本前不启动。

## 16. 两周启动清单

### 第 1 周

- 建立 pnpm monorepo、CI、preview 环境和版本锁定。
- 完成 App Shell、Canvas、错误边界、Loading UI 和设置持久化。
- 实现玩家控制器、简化碰撞、输入抽象和安全重生。
- 定义 `WorldManifest`、`ZoneManifest`、`Exhibit`、`StoryTimeline` Zod schema。
- Blender 制作灰盒：入口、门厅、一个展厅、一个出口。
- 建立 `inspect -> optimize -> validate -> budget` 资产脚本。

### 第 2 周

- 完成 `park-entry -> kobe-lobby -> kobe-timeline` 三 Zone 路由。
- 实现 critical/near/optional 加载、取消和资源释放。
- 接入一段旁白、字幕、环境声和用户手势启用声音。
- 完成一个展品状态机、一个自动导览节点和一个恢复点。
- 在一台 iPhone、一台 Android、一台 Windows 集显和一台桌面独显设备实测。
- 输出 P1 技术样板报告：加载瀑布、FPS、draw calls、三角形、纹理内存估算和已知缺陷。

## 17. 从空目录启动的命令

以下命令是工程初始化基线，不代表已经创建了项目：

```powershell
New-Item -ItemType Directory nba-memorial-park
Set-Location nba-memorial-park

corepack enable
corepack prepare pnpm@11.22.0 --activate
pnpm init
pnpm dlx create-vite@9.1.2 apps/web --template react-ts

pnpm --dir apps/web add `
  react@19.2.8 react-dom@19.2.8 `
  three@0.185.1 `
  @react-three/fiber@9.7.0 `
  @react-three/drei@10.7.8 `
  @react-three/rapier@2.2.0 `
  zustand@5.0.15 zod@4.4.3

pnpm --dir apps/web add -D `
  typescript@7.0.2 vitest@4.1.11 @playwright/test@1.62.1 `
  @types/three@0.185.4

New-Item -ItemType Directory apps/api, packages/contracts
pnpm --dir apps/api init
pnpm --dir apps/api add `
  fastify@5.12.1 drizzle-orm@0.45.2 pg pino zod@4.4.3
pnpm --dir apps/api add -D `
  typescript@7.0.2 tsx drizzle-kit @types/node @types/pg
```

仓库随后补充 `pnpm-workspace.yaml`，再创建 `apps/admin` 和其余 `packages/*`。初始化 PR 只搭骨架、规范和一间灰盒房，不同时引入正式高模资产。

根目录 `pnpm-workspace.yaml`：

```yaml
packages:
  - apps/*
  - packages/*
```

根 `package.json` 至少固定包管理器并提供统一入口：

```json
{
  "private": true,
  "packageManager": "pnpm@11.22.0",
  "scripts": {
    "dev": "pnpm -r --parallel dev",
    "build": "pnpm -r build",
    "typecheck": "pnpm -r typecheck",
    "test": "pnpm -r test",
    "assets:validate": "node tools/validate-assets.mjs",
    "assets:budget": "node tools/check-budgets.mjs"
  }
}
```

### 17.1 环境变量合同

```dotenv
# apps/web/.env.local
VITE_CONTENT_API_URL=http://localhost:3001
VITE_ASSET_BASE_URL=http://localhost:5173/assets
VITE_RELEASE_CHANNEL=local
VITE_TELEMETRY_ENABLED=false

# apps/api/.env
NODE_ENV=development
PORT=3001
DATABASE_URL=postgresql://app:app@localhost:5432/memorial_park
REDIS_URL=redis://localhost:6379
ASSET_BUCKET=memorial-park-local
ASSET_PUBLIC_BASE_URL=http://localhost:9000/memorial-park-local
SESSION_SECRET=local-only-replace-in-managed-secrets
```

- Web 端只允许 `VITE_` 前缀的公开配置，任何密钥不得进入前端构建。
- staging/production 配置由托管 Secret 服务注入，不提交 `.env`。
- 应用启动时校验全部必需变量；缺失时直接失败并输出变量名，不回退到隐含生产默认值。

## 18. 上线验收标准

只有以下项目全部满足，v1 才可公开发布：

### 功能

- 游客无登录完成入口到纪念空间的完整旅程。
- 键鼠、触屏和自动导览都能完成核心流程。
- 刷新、断网重连和 Zone 加载失败均有明确恢复路径。
- 旁白、字幕、音量、减少运动和 2D 降级工作正常。
- 留言经过限流、过滤和人工审核，不会直接公开未审内容。

### 性能与稳定性

- 目标设备矩阵达到第 10 节的 FPS、加载与内存标准。
- 所有 Zone 通过资产预算和 glTF 校验。
- 30 分钟 soak test、20 次 Zone 往返无持续资源增长。
- 冷缓存、10 Mbps 和 150 ms RTT 条件下仍能进入体验。
- 发布和回滚演练成功，旧 release 可在 5 分钟内恢复。

### 内容与合规

- 每项荣誉、年份和故事通过内容审核。
- 每项受保护媒体存在有效 rights record。
- 隐私说明、Cookie/分析选择、留言规则和数据删除入口就绪。
- 无障碍人工检查完成；自动检查不是唯一证据。

### 缺陷门槛

- P0/P1：必须为 0。
- P2：不得影响主旅程、内容准确性、权利、支付/身份或数据安全；其余必须有负责人和修复日期。
- P3/P4：进入正常版本迭代。

## 19. 主要风险与处理

| 风险 | 早期信号 | 处理 |
|---|---|---|
| 授权延迟 | 正式素材无法进入 staging | 用占位内容开发；权利清单在 P0 锁定；不让技术进度制造默认授权事实 |
| 地图过大 | 首屏过慢、内存持续上涨 | Zone 化、局部原点、资源引用计数、预算门禁 |
| 视觉追求挤压性能 | 透明材质、实时灯光和 4K 贴图堆积 | 技术美术审查、烘焙、LOD、自动质量档和真机验收 |
| 内容像 3D PPT | 用户只看一两个展品就离开 | 先写空间叙事脚本，再做建筑；每厅只有一个核心情绪与行为 |
| 移动交互难用 | 误触、晕动、无法完成流程 | 自动导览、目的地点击、低刺激模式和更短展厅路径 |
| 依赖升级破坏渲染 | Shader、Loader 或 R3F 行为变化 | 锁版本、视觉回归、独立升级 PR，不跨大版本自动升级 |
| 留言滥用 | 垃圾、攻击性内容 | 默认先审后发、限流、举报、封禁、审计与最小化存储 |
| 多人需求提前侵入 | 单人架构被网络状态绑死 | v1 保持本地权威交互；多人以事件适配层接入，不改内容模型 |

## 20. 决策记录与官方依据

- Three.js `GLTFLoader` 支持 Meshopt、Draco 和 KTX2 等 glTF 扩展：<https://threejs.org/docs/pages/GLTFLoader.html>
- Three.js WebGLRenderer 当前使用 WebGL2；可通过 `renderer.info` 观测 draw calls、geometry 和 texture：<https://threejs.org/docs/pages/WebGLRenderer.html>
- WebGPURenderer 可使用 WebGPU 并回退到 WebGL2，但 v1 仍以已验证兼容路径为准：<https://threejs.org/docs/pages/WebGPURenderer.html>
- Three.js 不会自动释放所有 GPU 资源，Zone 退出必须显式 dispose：<https://threejs.org/manual/en/how-to-dispose-of-objects.html>
- React Three Fiber Canvas 与 React 场景组织：<https://r3f.docs.pmnd.rs/getting-started/your-first-scene>
- React Three Rapier v2 对应 R3F v9 与 React 19：<https://github.com/pmndrs/react-three-rapier>
- 浏览器音频需要从用户手势创建或恢复 AudioContext：<https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices>
- glTF Transform CLI 用于 inspect、Meshopt、KTX2 和资产优化：<https://github.com/donmccurdy/glTF-Transform>

## 21. 立即执行的下一项工作

立项后的第一个工程任务不是制作完整公园，而是交付一个 90 秒灰盒样板：

```text
入口广场
  -> 玩家移动与自动导览
  -> 门户预加载
  -> 展厅内一个雕塑和一个可交互故事
  -> 一段旁白与字幕
  -> 返回入口并证明资源已释放
```

这个样板必须同时在桌面和真实手机运行，并输出性能记录。只有它通过，才进入正式建筑、雕塑和媒体资产生产。这样可以在成本最低的时候验证 Three.js 世界分区、加载、交互、音频和移动性能这五个最高风险环节。
