# 面试现场 · Interview Stage

付完款，订单页怎么还显示未支付？模型已经输出了，网页为什么还不出字？「面试现场」提供 104 个 **Java 后端**和 **AI 应用后端**场景，正文包含现场记录、实现片段、推导和反例。其中 6 场提供可在浏览器运行的对照。完整原理和追问集中在题解库，可查 86 道题、85 个动画和 14 个分步推演。

[开始使用](#快速开始) · [示例场次](#示例场次) · [开发与部署](#开发与部署) · [项目文档](#项目文档)

![秒杀场景的条件扣减与队列预算，以及最后一件库存的反例运行结果。](docs/reading-preview.webp)

## 快速开始

在仓库根目录使用 Node.js 20+ 运行以下命令。

```bash
npm ci
npm run dev
```

打开终端显示的地址，默认是 `http://localhost:5173`。

- 点击「阅读文档」开始**场景精读**。每场都有中级和高级两档社招练习。中级用 SQL、日志或并发顺序验证实现。高级改变本场的容量、业务或故障条件，先自己选方案，再展开对照取舍依据。有「运行反例」按钮的场次可直接比较结果。点「相关题解」可以补对应原理。
- 点击「打开题解库」按主题查完整题解。每个主题先给结论，再用实例、动画和追问讲清怎么做。故障推演可逐步展开证据与分析。
- 点击「模拟面试」选择亲自作答或旁观。每轮从实际问题聊起，系统作答先给判断，再讲原因和做法。练习中可接管作答、暂停、调速和复盘，进度与掌握标记保存在当前浏览器。

## 示例场次

启动后，把下面的路径拼到站点地址。题目链接可以直接打开和分享。

| 方向 | 示例 | 路径 |
| --- | --- | --- |
| Java 后端 | 读一场旧值回填故障的现场记录和验收条件 | `#/read/bytedance-backend-001` |
| Java 后端 | 算秒杀队列上限，运行两个请求抢最后一件的反例 | `#/read/bytedance-backend-002` |
| Java 后端 | 中级验证并发退款上限，高级推演两亿行旧账如何接入去重 | `#/read/bytedance-backend-003` |
| AI 应用后端 | 中级逐题核对新旧模型，高级判断哪些用户适合试用新版 | `#/read/ai-backend-004` |
| Java 后端 | 在题解库看最后一件库存怎样用条件 UPDATE 原子扣减 | `#/topics/flash` |
| AI 应用后端 | 读第九天退款问题的新旧条款冲突与对照实验 | `#/read/ai-backend-001` |
| AI 应用后端 | 展开 SSE 断线、缺段与结算的完整推演 | `#/topics/case-sse-gateway` |
| Java 后端 | 从支付与记账两库的提交边界还原场景 | `#/read/alibaba-backend-001` |
| 模拟练习 | 进入「付完款，订单页怎么还显示未支付？」场次 | `#/interview/bytedance-backend-001` |

## 开发与部署

应用使用 React、TypeScript 和 Vite。启动、测试和构建会自动整理题库。模拟台词有匹配的预录音轨时优先播放，否则使用设备中文语音或字幕。 [语音维护](HANDOFF.md#语音维护)

| 命令 | 用途 |
| --- | --- |
| `npm test` | 校验场次、动画覆盖、状态机和语音回归 |
| `npm run build` | 运行类型检查并生成 `dist/` |
| `npm run preview` | 本地预览已构建的 `dist/` |

部署到 GitHub Pages 时，在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。推送到 `main` 或手动运行 **Deploy GitHub Pages** 工作流，测试通过后会构建并发布 `dist/`。产物支持部署在仓库子路径。 [GitHub Pages 发布流程](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## 项目文档

- [设计](DESIGN.md) · 阅读版交互、题库生成、面试状态机与语音链路
- [维护交接](HANDOFF.md) · 代码入口、题库与动画维护、合成语音和发布验收
- [开发进度](PROGRESS.md) · 已交付功能、验证记录与线上验收状态
