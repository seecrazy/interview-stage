# 面试现场

面向 Java 后端和 AI 应用后端的技术面试模拟器。104 场模拟覆盖 5 个公司或方向分组，每场有 2–3 轮，包含项目深挖、递进追问、手撕和系统设计。剧本为模拟编排。

## 本地启动

需要 Node.js 20+。

```bash
npm ci
npm run dev
```

```bash
npm test
npm run build
npm run preview
```

安装后，应用使用浏览器设备语音或静音字幕即可运行。面试页面使用 `#/interview/<id>` 路由，刷新和直达链接都走同一个静态入口。

## 使用方式

1. 在首页按公司、方向或主题筛选场次。选择「亲自面试」或「旁观学习」，点击「开始面试」。
2. 用舞台顶部的「接管作答」「交还系统」切换候选人所有权。「查看系统作答」仅代答当前发言。倒计时内可以编辑答案，归零后有 30 秒等待期，随后由系统接续当前答复。
3. 完成主问和该题全部追问后，打开复盘查看参考答案并标记掌握。参与、旁观和掌握记录存在当前浏览器。重新入场时可继续该模式的进度。
4. 顶部可调 0.75–2 倍速、静音或打开语音设置。参与时默认以文字展示你的回答，可以在设置中开启朗读。

## 局域网 TTS

在「语音设置」中选择「本地 TTS」即可试听。预填接口为 `http://192.168.1.68:50001/gradio_api/call/generate_audio`，使用 Gradio 队列生成 WAV，面试官用预训练音色「中文男」，候选人用「中文女」。

其他 TTS 服务可选择「直接返回音频」，配置完整 URL、GET/POST、文本字段和可选 JSON 参数。服务需返回浏览器可播放的 WAV、MP3 等音频。局域网音源失败时会依次降级到设备上的中文语音和静音字幕。

浏览器必须能访问该地址。跨域服务需对开发或生产站点开放对应 CORS 来源，JSON POST 还需处理 OPTIONS 预检。HTTPS 网站访问局域网可能需要浏览器授予权限，部分浏览器可能要求 TTS 使用可信 HTTPS。 [Chrome 局域网访问说明](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access)

## GitHub Pages

将仓库推送到 GitHub 后，在 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。推送 `main` 或手动运行 **Deploy GitHub Pages** 工作流会启动测试、构建和部署。产物使用相对资源路径，站点可放在仓库子路径。 [GitHub Pages 发布源文档](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-site)

## 维护文档

- [设计](DESIGN.md)
- [进度](PROGRESS.md)
- [交接](HANDOFF.md)
