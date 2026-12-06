# 面试现场

面向 Java 后端和 AI 应用后端的技术面试模拟器。104 场模拟覆盖 5 个公司或方向分组，每场有 2–3 轮，按 1× 旁观预计约 59–60 分钟。剧本从项目深挖进入技术基础、手撕、线上故障与系统设计，最后以交付复盘和候选人反问收尾。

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

安装后，应用可使用随站点发布的预合成语音、浏览器设备语音或静音字幕。面试页面使用 `#/interview/<id>` 路由，刷新和直达链接都走同一个静态入口。

## 使用方式

1. 在首页按公司、方向或主题筛选场次，查看全场预计观看时间。入场页还显示每轮耗时，估算按 1× 完整旁观计算。选择「亲自面试」或「旁观学习」，点击「开始面试」。
2. 用舞台顶部的「接管作答」「交还系统」切换候选人所有权。「查看系统作答」仅代答当前发言。倒计时内可以编辑答案，归零后有 30 秒等待期，随后由系统接续当前答复。
3. 在舞台点击「暂停面试」，语音、字幕、倒计时和自动推进都会停下。暂停期间可以继续编辑草稿，点击「继续面试」后从当前位置接上。
4. 完成主问和该题全部追问后，打开复盘查看参考答案并标记掌握。参与、旁观和掌握记录存在当前浏览器。重新入场时可继续该模式的进度。
5. 顶部可调 0.75–2 倍速、静音或打开语音设置。参与时默认以文字展示你的回答，可以在设置中开启朗读。

## 预合成语音

104 场剧本的全部发言都有随站点部署的预合成 MP3，共 580 段剧本音频和 1 段试听。剧本播放由站点传输静态音频，支持在无法访问局域网 TTS 的环境中使用。音频缺失或播放失败时使用设备中文语音或静音字幕。预合成只覆盖剧本中的面试官提问和系统回答，用户现场输入的内容可按设置用设备语音朗读。

如需重新合成，请安装 FFmpeg 和 FFprobe，并通过 `INTERVIEW_TTS_ENDPOINT` 指定自己可访问的 Gradio 合成接口。以下以运行在本机的服务为例。

```bash
INTERVIEW_TTS_ENDPOINT=http://localhost:7860/gradio_api/call/generate_audio npm run record:audio
npm run record:audio -- --check
```

面试官使用预训练「中文男」，候选人使用「中文女」。输出保存到 `public/audio/`，已生成的片段会自动跳过。批处理完成后用 FFprobe 测量全部音轨，页面以实测音轨和字幕节奏估算观看时长。首次全量生成后，将 MP3 作为静态资源随仓库一起提交。正常开发、构建和部署无需连接 TTS 服务。可用 `INTERVIEW_TTS_JOBS` 设置并发数。

### 局域网实时 TTS

可在语音设置中选「本地 TTS」，填写自己可访问的服务地址，再用「试听」测试连接。剧本播放优先使用已有 MP3，缺失时请求局域网；用户现场输入开启朗读后也可使用该音源。自定义服务可选择「直接返回音频」，配置完整 URL、GET/POST、文本字段和可选 JSON 参数。

实时模式要求后端开放站点来源的 CORS，HTTPS 正式站在浏览器要求时还需授予局域网权限。静态 MP3 直接由站点传输。 [Chrome 局域网访问说明](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access)

## GitHub Pages

将仓库推送到 GitHub 后，在 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。推送 `main` 或手动运行 **Deploy GitHub Pages** 工作流会启动测试、构建和部署。产物使用相对资源路径，站点可放在仓库子路径。 [GitHub Pages 发布源文档](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-site)

## 维护文档

- [设计](DESIGN.md)
- [进度](PROGRESS.md)
- [交接](HANDOFF.md)
