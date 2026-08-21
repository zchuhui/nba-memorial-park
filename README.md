# 传奇纪念公园

Three.js / React Three Fiber 灰盒技术样板。当前实现对应技术方案中的首个工程门槛，用于验证 Zone 路由、预加载、第一人称控制、交互叙事、音频解锁、字幕、2D 降级和 GPU 资源释放。

当前内容全部是虚构占位内容，不包含 NBA、球队或具体球星的正式名称、肖像、标识、比赛素材及音乐。

## 启动

```powershell
pnpm install
pnpm dev
```

浏览器访问 <http://127.0.0.1:5173>。

## 验证

```powershell
pnpm check
```

`pnpm check` 会执行类型检查、单元测试、manifest/资源引用校验、移动端资源预算检查和生产构建。

## 当前工作区

```text
apps/web                 React/R3F 游客端灰盒
packages/contracts       manifest 和内容 Zod 合同
packages/world-engine    manifest 仓库、release 锁定和资源作用域
tools                    manifest、checksum 和预算门禁
docs                     实施状态与后续验收说明
```

详细边界见 [`docs/implementation-status.md`](docs/implementation-status.md)。
