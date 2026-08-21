# Kobe Hall source assets

- `kobe-memorial-mural-master.png`：由内置图像生成工具生成的主纪念壁画源图。
- `career-timeline-panorama-v2.png`：五章生涯时间长廊全景。
- `spirit-stories-panorama-v2.png`：训练、伤病、坚持与创作全景。
- `quiet-memorial-panorama-v2.png`：低刺激静谧纪念空间全景。
- `environment-prompts-v2.md`：三张重建视觉的完整生成提示词。
- 雕塑源模型由 `tools/generate-kobe-assets.mjs` 程序化生成，确保 LOD 可以重复构建。

源文件不直接部署。运行 `pnpm assets:kobe` 后，staging 文件会被 Meshopt/KTX2 优化并以内容哈希发布到 Web public assets。
