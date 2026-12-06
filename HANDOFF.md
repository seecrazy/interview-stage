# 交接

本仓库的开发分支为 `main`。本次交付通过本地 Git 提交，远端推送与 Pages 设置由仓库所有者操作。

## 代码入口

| 文件 | 用途 |
| --- | --- |
| `src/main.tsx` | 首页、准备页、Hash 路由和持久化设置 |
| `src/Stage.tsx`、`src/styles.css` | 双角色舞台、答题表单、动画、复盘和对话记录 |
| `src/session.ts` | 纯状态机，阶段编号、发言所有权、倒计时与完成判定 |
| `src/speech.ts` | 设备语音、局域网请求、静音字幕以及清理与超时 |
| `src/storage.ts` | 两套 localStorage 进度和掌握标记 |
| `scripts/questions.mjs`、`scripts/generate.mjs` | 核心题、追问链、场次编排和分块生成 |
| `scripts/app.test.mjs` | 内容、状态机、进度和语音回归 |
| `.github/workflows/deploy.yml` | Node 20 测试、构建和 Pages 官方部署 |

## 接续维护

题库在 `dev`、`test` 和 `build` 前生成。修改核心题与编排脚本后，运行 `npm test` 核验场次、同场题目 ID、追问和答复。已发布的场次 ID 与题目 ID 会被进度引用，调整题序时应保留这些 ID。

当前采用原生 Hash API 实现路由，舞台转场使用 CSS。开发时 npm 网络不可用，现有缓存仅覆盖 React、Vite 和 TypeScript 等基础依赖。两处的行为分别由 `main.tsx` 和 `Stage.tsx` 接管。

`192.168.1.68:50001` 已验证是 Gradio 服务。接口元数据在 `/gradio_api/info`，合成使用 `/gradio_api/call/generate_audio`，完成事件返回 Windows 文件路径。服务公布的链接带 `/gradio_a` 前缀，内网直连时应用从已配置的 API 路径派生文件下载地址，并编码路径保留反斜杠。更换 Gradio 服务时确认合成参数顺序和音色。自定义直出服务可配置 GET/POST、字段与附加参数。

Pages 的远端部署验证需要拥有者推送后查看 Actions 运行记录，并在部署地址打开首页、刷新面试详情深链接和检查旁观进度。参见 [README](README.md)。
