# 维护交接

## 代码入口

| 文件 | 用途 |
| --- | --- |
| [src/main.tsx](src/main.tsx) | 场次目录、Hash 路由、场次加载、模拟准备与音频设置 |
| [src/ReadingView.tsx](src/ReadingView.tsx)、[src/reading.css](src/reading.css) | 场景精读、题解库、旧题单深链接与打印样式 |
| [src/data/scene-reading.mjs](src/data/scene-reading.mjs) | 104 场的现场记录、处理取舍、验收条件及题解引用 |
| [src/data/scene-engineering.mjs](src/data/scene-engineering.mjs)、[src/data/scene-experiments.mjs](src/data/scene-experiments.mjs) | 场次正文的实现片段和反例，以及可运行的简化对照 |
| [src/data/scene-practice.mjs](src/data/scene-practice.mjs) | 按场次 ID 维护中级任务、高级问题和取舍依据，以及可选的练习样本 |
| [scripts/interview-editorial.mjs](scripts/interview-editorial.mjs)、[src/data/reading-copy.mjs](src/data/reading-copy.mjs) | 场次标题、开场情境、章节编排和阅读正文 |
| [src/data/reading-cases.mjs](src/data/reading-cases.mjs) | 分步证据、参考分析、回归验收与阅读版追问扩写 |
| [src/data/reading-depth.mjs](src/data/reading-depth.mjs)、[src/data/reading-followups.mjs](src/data/reading-followups.mjs) | 主问结论、代码与验证方法，以及全部追问的阅读版问法和验证细节 |
| [src/TechnicalAnimation.tsx](src/TechnicalAnimation.tsx)、[src/data/reading-demos.mjs](src/data/reading-demos.mjs) | 动画播放控件与按题目 ID 编写的分步内容 |
| [scripts/questions.mjs](scripts/questions.mjs)、[scripts/case-work.mjs](scripts/case-work.mjs)、[scripts/generate.mjs](scripts/generate.mjs) | 核心题、场景案例、面试编排和分块生成 |
| [scripts/spoken-main.mjs](scripts/spoken-main.mjs)、[scripts/spoken-followups.mjs](scripts/spoken-followups.mjs) | 模拟面试主问的台词与追问答法，追问的问法也用于阅读题解 |
| [src/data/index.ts](src/data/index.ts)、[src/data/chunk.mjs](src/data/chunk.mjs) | 场次数据类型、目录、分块加载和还原 |
| [src/Stage.tsx](src/Stage.tsx)、[src/session.ts](src/session.ts)、[src/playback-clock.ts](src/playback-clock.ts) | 模拟舞台、会话状态机、阶段推进和可暂停时钟 |
| [src/speech.ts](src/speech.ts)、[src/local-tts.mjs](src/local-tts.mjs)、[src/data/dialogue.mjs](src/data/dialogue.mjs) | 音轨与设备语音播放、Gradio 传输、台词和预计观看时长 |
| [src/storage.ts](src/storage.ts) | 亲答进度、旁观进度和掌握标记 |
| [scripts/record-audio.mjs](scripts/record-audio.mjs)、[src/data/recording-durations.json](src/data/recording-durations.json) | 音频合成、断点续跑和实测时长索引 |
| [scripts/app.test.mjs](scripts/app.test.mjs)、[deploy.yml](.github/workflows/deploy.yml) | 项目回归测试和 Pages 工作流 |

## 题库与动画维护

1. 修改核心题或案例源。调整题序时保留已发布的场次 ID 和题目 ID，它们同时用于深链接、动画查找和进度记录。
2. 按前置知识把题目加入 `scripts/interview-editorial.mjs` 的对应章节。主问在 `spoken-main.mjs` 编写面试台词，在 `reading-copy.mjs` 和 `reading-depth.mjs` 编写阅读题解。新增或修改追问时，在 `reading-followups.mjs` 补问法和验证方法，在 `spoken-followups.mjs` 补回答。先讲判断，再讲做法和验证。需要用术语时，在上下文里讲清它指什么。
3. 新增技术题时，在 `src/data/reading-demos.mjs` 用相同题目 ID 添加三步演示。每步包含短标题、示例数据或状态、因果解释。具体数值可以用作示例，流程应与正文章节中的约束一致。
4. 运行 `npm test`。它会重建生成数据，校验章节先后、同场题目 ID 唯一、追问完整性、正文与动画覆盖和纯台词时长。`dev` 和 `build` 也会生成数据，生成产物位于 `src/data/generated/`。
5. 新增场次按稳定 ID 添写标题与 `scene-reading.mjs` 的案例，并在 `scene-engineering.mjs` 给出落地步骤和一个会使错误实现失败的输入。在 `scene-practice.mjs` 用同一个场次 ID 填写 `exercise`（中级动手任务）、`tradeoff`（高级约束和问题）及 `discussion`（选型依据）。需要另给一组数据时，配对填写 `sample` 和 `sampleAnswer`，题干写清假设，结果可从样本复算。通用知识从相关题解引用。检查场次、题单、旧题目链接、库内追问和动画。修改了模拟发言时，按下节补录音频。

扩写推演时，每次追问补一条会改变判断的证据，例如最终送入模型的片段、消费位点或请求时间线。分析写清看到不同结果该去查哪一层，最后用能复现的输入和预期结果验收。现有示例使用构造的现场记录。

## 语音维护

### 预合成语音

站点只按实际发言内容加载预录音轨。台词缺少预录时，使用设备中文语音或字幕。录音工具使用 Node.js 和 FFprobe。

如果本机的 `edge-tts` 已能联网合成，可以从项目目录批量录制并校验。

```bash
npm run record:audio -- --edge
npm run record:audio -- --edge --check
```

Edge 录音默认一个并发，面试官用 `zh-CN-YunxiNeural`，候选人用 `zh-CN-XiaoxiaoNeural`。收到完整 MP3 后才保存到音频目录。任务中断后重新运行同一条命令就会跳过已录好的台词。站点优先使用与当前台词匹配的 Edge 音轨，其次使用已有的 Gradio 音轨。

用 Gradio 生成时需要带 `libmp3lame` 的 FFmpeg。

```bash
INTERVIEW_TTS_ENDPOINT=http://localhost:7860/gradio_api/call/generate_audio npm run record:audio
npm run record:audio -- --check
```

示例地址按实际服务替换。Gradio 默认两个并发。两种合成方式都可以通过 `INTERVIEW_TTS_JOBS` 设置 1–4 个并发任务。合成后将新增 MP3 和 `src/data/recording-durations.json` 一起提交。`--check` 根据生成计划检查文件和实测时长，加 `--edge` 会要求每条都有 Edge 音轨。更换音色或合成契约时，在 `scripts/recording-ids.mjs` 更新对应的配置。

Gradio 的接口元数据位于 `/gradio_api/info`，合成接口为 `/gradio_api/call/generate_audio`。适配器按顺序读取分段路径、拼接 WAV，并去掉结束事件重复返回的末段。服务经反向代理时，文件下载使用配置中已连通的 API 路径派生地址。更换服务时确认参数顺序以及面试官「中文男」、候选人「中文女」两种音色。

### 局域网实时音源

在模拟页面的「语音设置」选择「本地 TTS」，填写服务地址并试听。自定义直出服务可选 GET 或 POST，支持自定义文本字段和附加 JSON 参数。服务端需允许站点来源通过 CORS，浏览器请求局域网资源时按提示授予访问权限。 [Chrome 局域网访问说明](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access)

## 发布与验收

在 `main` 推送后查看 **Deploy GitHub Pages** 运行记录，也可在 Actions 中手动触发。首次启用见[部署步骤](README.md#开发与部署)。发布后可用下面的入口核验实际站点路径和深链接。

- 从目录打开退款场 `#/read/bytedance-backend-003`。在中级练习展开「核对样本结果」，检查两笔 70 元退款争用 100 元余额的结果。在高级练习展开「查看取舍依据」，确认讨论的是存量退款表迁移。再打开无附加样本的场次，核对两档任务都能读到。
- 刷新单题深链接并播放动画。
- 打开模拟准备页并试听，确认站点内 MP3 可播放。检查暂停、继续以及浏览器内记录的旁观进度。
- 部署地址上的局域网 TTS 走单独验收，检查浏览器权限、CORS 和真实服务的试听结果。
