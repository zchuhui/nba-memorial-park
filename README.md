# NBA 巨星纪念公园

Three.js / React Three Fiber 驱动的可游览篮球巨星纪念公园。当前版本采用“科比馆优先”的内容路线：科比个人馆由五章生涯长廊、五冠荣誉门禁、四组精神故事和低刺激纪念空间组成，乔丹、詹姆斯、库里等巨星已进入可扩展展馆目录。

项目仍处于原创概念样片阶段；未使用联盟或球队标识、比赛素材和商业音乐。面向公开发行前仍需单独完成姓名、肖像和内容权利审核。

## 启动

```powershell
pnpm install
pnpm dev
```

浏览器访问 <http://127.0.0.1:5180>。

## 验证

```powershell
pnpm check
```

`pnpm check` 会执行类型检查、单元测试、manifest/资源引用校验、移动端资源预算检查和生产构建。

重新生成并发布科比馆资产：

```powershell
pnpm assets:kobe
```

该命令会生成桌面/移动两级精细纪念雕塑 GLB、执行 Meshopt 合批与压缩，将三张 2K 环境全景编码为带 mipmap 的 KTX2/UASTC，并以 SHA-256 内容地址写入 web 公共资源目录。

## 当前工作区

```text
apps/web                 React/R3F 游客端与科比个人馆
packages/contracts       manifest 和内容 Zod 合同
packages/world-engine    manifest 仓库、release 锁定和资源作用域
assets/source            可追溯的科比馆原始视觉与生成提示词
tools                    GLB/KTX2 资产流水线、checksum 和预算门禁
docs                     实施状态与后续验收说明
```

详细边界见 [`docs/implementation-status.md`](docs/implementation-status.md)，馆内事实校对来源见 [`docs/kobe-content-sources.md`](docs/kobe-content-sources.md)。
