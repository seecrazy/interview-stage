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

真实的 `192.168.1.68:50001` 在开发环境中无法连接。联调时先在语音设置输入真实完整路径，配置 GET 或 POST、字段与额外参数，确认响应的 Content-Type 和跨域访问，然后使用试听按钮验证。浏览器语音测试可切换设备中文语音，或让音源不可用观察字幕降级。设备与浏览器的中文音色可用性会有差异。

Pages 的远端部署验证需要拥有者推送后查看 Actions 运行记录，并在部署地址打开首页、刷新面试详情深链接和检查旁观进度。参见 [README](README.md)。
