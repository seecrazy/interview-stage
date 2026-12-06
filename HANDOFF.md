# 交接

本仓库的开发分支为 `main`。本次交付通过本地 Git 提交，远端推送与 Pages 设置由仓库所有者操作。

## 代码入口

| 文件 | 用途 |
| --- | --- |
| `src/main.tsx` | 首页、准备页、Hash 路由和持久化设置 |
| `src/Stage.tsx`、`src/styles.css` | 双角色舞台、答题表单、动画、复盘和对话记录 |
| `src/session.ts` | 纯状态机，阶段编号、发言所有权、倒计时与完成判定 |
| `src/playback-clock.ts` | 支持暂停的会话时钟，统一控制推进、字幕和语音超时 |
| `src/speech.ts`、`src/local-tts.mjs` | 音频播放器、设备语音、Gradio 传输、降级与超时 |
| `scripts/record-audio.mjs` | 去重语音计划的合成、压缩、断点续跑和时长测量 |
| `src/storage.ts` | 两套 localStorage 进度和掌握标记 |
| `scripts/questions.mjs`、`scripts/case-work.mjs`、`scripts/generate.mjs` | 核心题、深挖案例、场次编排和分块生成 |
| `src/data/dialogue.mjs`、`src/data/chunk.mjs` | 实际台词、观看时长估算、场次分块还原 |
| `scripts/app.test.mjs` | 内容、状态机、进度和语音回归 |
| `.github/workflows/deploy.yml` | Node 20 测试、构建和 Pages 官方部署 |

## 接续维护

题库在 `dev`、`test` 和 `build` 前生成。修改核心题与编排脚本后，运行 `npm test` 核验场次、同场题目 ID、追问和答复。每场按 1× 单独校验纯台词超过 40 分钟。已发布的场次 ID 与题目 ID 会被进度引用，调整题序时应保留这些 ID。

当前采用原生 Hash API 实现路由，舞台转场使用 CSS。开发时 npm 网络不可用，现有缓存仅覆盖 React、Vite 和 TypeScript 等基础依赖。两处的行为分别由 `main.tsx` 和 `Stage.tsx` 接管。

Gradio 接口元数据在 `/gradio_api/info`，合成使用 `/gradio_api/call/generate_audio`，生成过程可回传多个 Windows 文件路径，结束事件通常重复末段。适配器按到达顺序拼接全部 WAV。当服务返回的链接带反向代理前缀时，适配器从已配置的 API 路径派生文件下载地址，并编码文件路径。更换 Gradio 服务时确认合成参数顺序和音色。自定义直出服务可配置 GET/POST、字段与附加参数。

仓库已携带覆盖全部 104 场的预合成音轨。编辑剧本后，只需合成新增及变更的台词。批量合成依赖 Node.js、带 `libmp3lame` 的 FFmpeg、FFprobe 以及可访问的局域网 Gradio 服务。按 [README](README.md#预合成语音) 设置 `INTERVIEW_TTS_ENDPOINT`，运行 `npm run record:audio`，然后用 `npm run record:audio -- --check` 核对覆盖率。应用构建从文件实际存在情况建立索引，并读取 `src/data/recording-durations.json` 校准估时。更换默认预训练音色或合成参数时同步调整 `scripts/generate.mjs` 的版本标识，避免复用旧音频。

Pages 的远端部署验证需要拥有者推送后查看 Actions 运行记录，并在部署地址打开首页、刷新面试详情深链接和检查旁观进度。参见 [README](README.md)。
