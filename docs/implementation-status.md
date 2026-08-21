# 灰盒垂直切片实施状态

版本：0.1.0  
对应 release：`release-graybox-001`

## 已实施

- pnpm workspace、固定依赖版本和统一检查入口。
- `WorldManifest`、`ZoneManifest`、多语言文本、资源 checksum、byte size、fallback 和最低客户端版本合同。
- 世界 manifest 与所有 Zone 的 `releaseId` 一致性检查，避免一次游览混用多个发布版本。
- `park-entry` 与 `memorial-gallery` 两个独立局部坐标 Zone。
- critical manifest 邻近预加载、可视过场、恢复点和加载错误页面。
- 桌面 WASD、鼠标观察和 E 键交互；触屏方向键与拖动观察。
- Rapier 胶囊玩家、简化静态 collider、安全封闭边界。
- 自动导览、单个占位雕塑、占位旁白、统一字幕时间轴。
- WebGL2 检测与共享内容合同驱动的 2D 导览。
- Zone 私有 geometry/material 资源作用域、显式释放和运行时资源计数。
- manifest 引用、文件 checksum、资源大小和移动 Zone 下载预算门禁。

## 有意未实施

- 正式球星姓名、肖像、联盟/球队标识、雕塑、比赛影像、采访或音乐。
- 后端 API、PostgreSQL、Redis、账号、留言和管理后台。
- GLB/KTX2 正式资产流水线；当前 Zone 使用程序化灰盒，下载大小为零。
- 多人同游、VR、商城和用户生成场景。

这些项目属于后续里程碑，不应以本次灰盒通过替代权利、内容、API 或生产环境验收。

## 下一门槛

1. 在固定的 Windows 集显、桌面独显、iPhone 和 Android 设备矩阵执行冷缓存测试。
2. 连续往返两个 Zone 20 次，确认 `active` 资源数稳定且 `disposed` 持续增加。
3. 导入一个自有或已授权 GLB，执行 Meshopt/KTX2、checksum 与预算流水线。
4. 固定身份、release 快照和国际化数据 ADR 后，再启动 Fastify/PostgreSQL API。
5. 只有权利清单存在明确授权路径后，才允许正式球星资产进入 staging。
