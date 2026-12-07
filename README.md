# 面试现场 · Interview Stage

付完款，订单页怎么还显示未支付？模型已经输出了，网页为什么还不出字？「面试现场」从这些工程问题出发，带你沿着请求看原理、排故障、做设计。104 场 **Java 后端**和 **AI 应用后端**面试都可以按章节阅读或进入模拟练习，配套 85 个分步动画和 14 个证据推演。

[开始使用](#快速开始) · [示例场次](#示例场次) · [开发与部署](#开发与部署) · [项目文档](#项目文档)

![阅读版界面。左侧是章节目录，右侧演示订单更新后如何使 Redis 缓存失效。](docs/reading-preview.webp)

## 快速开始

在仓库根目录使用 Node.js 20+ 运行以下命令。

```bash
npm ci
npm run dev
```

打开终端显示的地址，默认是 `http://localhost:5173`。

- 按公司、方向或主题筛选场次，点击「阅读文档」开始**逐章阅读**。每题先回答问题本身，再讲机制、边界和怎么验证。动画可逐步查看；展开「追问与解析」，可以继续读具体反例、对照实验和排查步骤。
- 读到故障推演时，先看日志或请求记录，想想下一条证据要从哪里拿，再展开分析。最后可以对照回归检查，判断修复覆盖了哪些失败路径。
- 点击「模拟面试」进入**模拟练习**，选择亲自作答或旁观。练习中可接管作答、暂停、调速和复盘。站点附带预合成语音，练习进度和掌握标记保存在当前浏览器。

## 示例场次

启动后，把下面的路径拼到站点地址。题目链接可以直接打开和分享。

| 方向 | 示例 | 路径 |
| --- | --- | --- |
| Java 后端 | 读订单缓存一致性，演示 MySQL 提交、Redis 失效和旧值回填 | `#/read/bytedance-backend-001/orders` |
| Java 后端 | 看最后一件库存怎样用条件 UPDATE 原子扣减 | `#/read/bytedance-backend-001/flash` |
| AI 应用后端 | 读知识库 RAG，演示权限检索、证据重排和引用核验 | `#/read/ai-backend-001/rag` |
| AI 应用后端 | 逐步查清引用了正确的文档却答错退款期限的原因 | `#/read/ai-backend-001/case-rag-evidence` |
| AI 应用后端 | 用生成 ID 和事件序号追踪 SSE 断线后的续传 | `#/read/ai-backend-002/case-sse-gateway` |
| Java 后端 | 从重复与乱序的支付回调还原退款和账本状态 | `#/read/alibaba-backend-001/payments` |
| 模拟练习 | 进入「付完款，订单页怎么还显示未支付？」场次 | `#/interview/bytedance-backend-001` |

## 开发与部署

应用使用 React、TypeScript 和 Vite。启动、测试和构建会自动整理题库。仓库附带的 MP3 可直接用于本地和静态站点，见[语音维护](HANDOFF.md#语音维护)。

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
