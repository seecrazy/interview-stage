import { StrictMode, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { AudioSettings, sourceLabels } from './AudioSettings'
import { catalog, difficultyLabels, formatWatchingTime, loadInterview, tracks, type Interview, type InterviewCard, type Ownership } from './data'
import { ReadingView, topicLabels, TopicLibrary } from './ReadingView'
import { Stage } from './Stage'
import { TechnicalAnimation } from './TechnicalAnimation'
import { readingDemos } from './data/reading-demos.mjs'
import { sceneReading } from './data/scene-reading.mjs'
import type { Completion } from './session'
import { readSettings, unlockSpeech, writeSettings, type Settings } from './speech'
import { progressFor, readProgress, recordCompletions, toggleMastered, writeProgress, type Progress } from './storage'
import './styles.css'
import './reading.css'

const groupOptions = [
  ['all', '所有公司'],
  ['bytedance', '字节跳动'],
  ['alibaba', '阿里巴巴'],
  ['tencent', '腾讯'],
  ['other', '其他大厂'],
  ['ai', 'AI 应用后端'],
]
const pageSize = 12
const interviewPath = /^\/(interview|read)\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?\/?$/
const topicPath = /^\/topics(?:\/([a-z0-9-]+))?\/?$/

function subscribeHash(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

function HashRouter({ children }: { children: (path: string) => ReactNode }) {
  const path = useSyncExternalStore(subscribeHash, () => window.location.hash.slice(1) || '/')
  useEffect(() => {
    const route = interviewPath.exec(path)
    if (route?.[1] !== 'read' || !route[3]) window.scrollTo(0, 0)
  }, [path])
  return children(path)
}

function Header({ settings, showAudio, onMute, onSettings, onSpeed }: {
  settings: Settings
  showAudio: boolean
  onMute: () => void
  onSettings: () => void
  onSpeed: (speed: number) => void
}) {
  return (
    <header className="site-header">
      <div className="wrap header-inner">
        <a className="wordmark" href="#/">
          <span className="logo" aria-hidden="true"><i /><i /><i /></span>
          <span>面试现场</span>
        </a>
        {showAudio && <div className="header-actions">
          <label className="sr-only" htmlFor="speed">播放速度</label>
          <select className="speed-select" id="speed" value={settings.speed} onChange={(event) => onSpeed(Number(event.target.value))}>
            {[0.75, 1, 1.25, 1.5, 2].map((speed) => <option key={speed} value={speed}>{speed}×</option>)}
          </select>
          <button type="button" className="button header-button" aria-pressed={settings.source === 'silent'} onClick={onMute}>
            <span className={`sound-icon ${settings.source === 'silent' ? 'sound-off' : ''}`} aria-hidden="true" />
            {settings.source === 'silent' ? '已静音' : '声音开启'}
          </button>
          <button type="button" className="button header-button" onClick={onSettings}>语音设置</button>
        </div>}
      </div>
    </header>
  )
}

function InterviewTile({ entry, progress }: { entry: InterviewCard; progress: Progress }) {
  const interactive = progressFor(progress, 'user', entry.id)
  const observer = progressFor(progress, 'auto', entry.id)
  return (
    <article className="interview-card">
      <div className="card-top">
        <span className={`company-mark tone-${entry.color}`} aria-hidden="true">{entry.short}</span>
        <span className={`difficulty ${entry.difficulty}`}>{difficultyLabels[entry.difficulty]}</span>
      </div>
      <p className="card-company">{entry.company}{entry.group === 'ai' ? '' : ` · ${entry.role}`}</p>
      <h3 id={`card-${entry.id}`}>{entry.title}</h3>
      <p className="card-distribution">模拟 {entry.roundCount} 轮 <span>·</span> {entry.questionCount} 题 <span>·</span>
        <strong title="按 1× 旁观估算">{formatWatchingTime(entry.estimatedSeconds)}</strong></p>
      <div className="card-actions">
        <a className="button primary" href={`#/read/${entry.id}`} aria-describedby={`card-${entry.id}`}>阅读文档 <span aria-hidden="true">↗</span></a>
        <a className="button outline" href={`#/interview/${entry.id}`} aria-describedby={`card-${entry.id}`}>模拟面试</a>
      </div>
      <div className="card-footer">
        <span>已参与 {interactive.done.length}/{entry.questionCount}</span>
        <span>{observer.fullyObserved.length === entry.questionCount ? '✓ 已观看' : `已旁观 ${observer.done.length}/${entry.questionCount}`}</span>
      </div>
    </article>
  )
}

function Home({ progress }: { progress: Progress }) {
  const [track, setTrack] = useState('all')
  const [group, setGroup] = useState('all')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(pageSize)
  const normalized = query.trim().toLowerCase()
  const matches = catalog.filter((item) => {
    const labels = sceneReading(item.id)?.topicIds.map(id => topicLabels.get(id)).join(' ') ?? ''
    return (track === 'all' || item.track === track) && (group === 'all' || item.group === group)
      && (!normalized || `${item.company} ${item.role} ${item.title} ${labels}`.toLowerCase().includes(normalized))
  })
  // Interleave company packs so the first view exposes both tracks.
  const ordered = [...matches].sort((a, b) => a.number - b.number)
  function chooseTrack(value: string) {
    setTrack(value)
    setGroup('all')
    setLimit(pageSize)
  }
  return (
    <main className="home" id="main-content">
      <section className="hero wrap">
        <div className="hero-copy">
          <h1>跟着一道问题<br /><span>读懂一条链路</span><b>。</b></h1>
          <p>从现场记录入手，练习定位故障、做技术取舍和验证修复。想补原理时，可以直接查题解库。</p>
          <div className="hero-actions">
            <button className="button primary hero-action" type="button" onClick={() => {
              const title = document.getElementById('catalog-title')
              title?.focus({ preventScroll: true })
              title?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
            }}>浏览场景 <span aria-hidden="true">↓</span></button>
            <a href="#/topics" className="button outline hero-action">打开题解库</a>
          </div>
        </div>
        <TechnicalAnimation steps={readingDemos.orders} title="动画示例 · 订单缓存一致性" preview />
      </section>
      <section className="catalog wrap" aria-labelledby="catalog-title">
        <div className="catalog-heading">
          <h2 id="catalog-title" tabIndex={-1}>选择一场面试</h2>
          <span className="catalog-count">{catalog.length} 场 · 每场可读</span>
        </div>
        <div className="catalog-toolbar">
          <div className="track-tabs" aria-label="方向">
            {tracks.map((item) => (
              <button type="button" key={item.id} aria-pressed={track === item.id} onClick={() => chooseTrack(item.id)}>{item.label}</button>
            ))}
          </div>
          <div className="filters">
            <label className="sr-only" htmlFor="company">公司</label>
            <select id="company" value={group} onChange={(event) => { setGroup(event.target.value); setLimit(pageSize) }}>
              {groupOptions.filter(([id]) => track === 'all' || id === 'all' || (track === 'ai-backend' ? id === 'ai' : id !== 'ai'))
                .map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
            <label className="search-field"><span className="search-icon" aria-hidden="true" />
              <span className="sr-only">搜索公司或主题</span>
              <input type="search" placeholder="搜索公司或主题" value={query} onChange={(event) => {
                setQuery(event.target.value)
                setLimit(pageSize)
              }} />
            </label>
          </div>
        </div>
        <div className="grid">
          {ordered.slice(0, limit).map((entry) => <InterviewTile key={entry.id} entry={entry} progress={progress} />)}
        </div>
        {!ordered.length && <p className="empty" role="status">没有找到符合条件的场次。</p>}
        {ordered.length > limit && <div className="more"><button type="button" className="button outline" onClick={() => setLimit(limit + pageSize)}>加载更多场次 <span aria-hidden="true">↓</span></button></div>}
      </section>
    </main>
  )
}

function InterviewLoader({ card, reading, children }: {
  card: InterviewCard
  reading: boolean
  children: (data: Interview) => ReactNode
}) {
  const [data, setData] = useState<Interview>()
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState(false)
  useEffect(() => {
    let active = true
    loadInterview(card).then((found) => {
      if (!active) return
      if (found) setData(found)
      else setError(true)
    }).catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [card, attempt])

  if (!data) {
    return <main className="wrap page-state" id="main-content">
      <a href="#/" className="back-link">← 返回场次</a>
      <h1>{error ? '暂时无法加载' : reading ? '正在加载阅读文档' : '正在准备面试'}</h1>
      {error && <button type="button" className="button primary" onClick={() => { setError(false); setAttempt(attempt + 1) }}>重新加载</button>}
    </main>
  }
  return children(data)
}

function InterviewRoute({ data, progress, settings, mutateProgress, audioSettingsOpen }: {
  data: Interview
  progress: Progress
  settings: Settings
  mutateProgress: (apply: (current: Progress) => Progress) => void
  audioSettingsOpen: boolean
}) {
  const card = data
  const [mode, setMode] = useState<Ownership>('user')
  const [started, setStarted] = useState<{ entry: Ownership; at: number }>()
  const record = useCallback((items: Completion[]) => mutateProgress((p) => recordCompletions(p, card.id, items)), [card.id, mutateProgress])
  if (started) return <Stage interview={data} entry={started.entry} startAt={started.at} settings={settings}
    progress={progress} onComplete={record} audioSettingsOpen={audioSettingsOpen}
    onMaster={(entry, id) => mutateProgress((p) => toggleMastered(p, entry, card.id, id))} />

  const saved = progressFor(progress, mode, card.id)
  const answered = mode === 'auto' ? saved.fullyObserved : saved.done
  const firstIncomplete = data.rounds.flatMap((round) => round.questions).findIndex((question) => !answered.includes(question.id))
  function start(at: number) {
    unlockSpeech(settings)
    setStarted({ entry: mode, at: Math.max(0, at) })
  }

  return (
    <main id="main-content" className="wrap prepare">
      <a href="#/" className="back-link">← 返回场次</a>
      <div className="prepare-layout">
        <div>
          <p className="room-meta">{card.company} <span>／</span> {card.role}</p>
          <h1>{card.title}</h1>
          <p className="interview-opening">{card.opening}</p>
          <p className="card-distribution">{card.roundCount} 轮 <span>·</span> {card.questionCount} 题 <span>·</span> {difficultyLabels[card.difficulty]}</p>
          <p className="prepare-duration"><strong>{formatWatchingTime(card.estimatedSeconds)}</strong> · 1× 旁观全场</p>
          <ol className="prepare-rounds">
            {data.rounds.map((round) => <li key={round.label}><strong>{round.label}</strong><span>{round.questions.length} 题 · {formatWatchingTime(round.estimatedSeconds)}</span></li>)}
          </ol>
        </div>
        <div className="prepare-panel">
          <h2>选择入场方式</h2>
          <div className="mode-options" aria-label="入场方式">
            <button type="button" aria-pressed={mode === 'user'} onClick={() => setMode('user')}>
              <strong>亲自面试</strong><span>在倒计时内提交你的思路和代码。</span>
            </button>
            <button type="button" aria-pressed={mode === 'auto'} onClick={() => setMode('auto')}>
              <strong>旁观学习</strong><span>由系统作答，随时接管候选人。</span>
            </button>
          </div>
          <p className="hint">当前音源 · {sourceLabels[settings.source]}</p>
          <div className="start-actions">
            <button className="button primary" type="button" onClick={() => start(firstIncomplete)}>
              {firstIncomplete > 0 ? `继续面试 · 第 ${firstIncomplete + 1} 题` : '开始面试'} <span aria-hidden="true">→</span>
            </button>
            {firstIncomplete > 0 && <button className="button outline" type="button" onClick={() => start(0)}>从头开始</button>}
            <a className="button outline" href={`#/read/${card.id}`}>阅读文档</a>
          </div>
        </div>
      </div>
    </main>
  )
}

function App() {
  const [progress, setProgress] = useState(() => readProgress())
  const progressRef = useRef(progress)
  const [settings, setSettings] = useState(readSettings)
  const [audioSettingsOpen, setAudioSettingsOpen] = useState(false)
  const [lastSource, setLastSource] = useState<Settings['source']>(() => settings.source === 'silent' ? 'recorded' : settings.source)

  useEffect(() => {
    const reload = () => {
      progressRef.current = readProgress()
      setProgress(progressRef.current)
    }
    window.addEventListener('storage', reload)
    return () => window.removeEventListener('storage', reload)
  }, [])
  const mutateProgress = useCallback((apply: (current: Progress) => Progress) => {
    const next = apply(readProgress(progressRef.current))
    progressRef.current = next
    writeProgress(next)
    setProgress(next)
  }, [])

  function persistAudio(next: Settings) {
    if (next.source !== 'silent') setLastSource(next.source)
    writeSettings(next)
    setSettings(next)
  }

  return (
    <>
      <a href="#main-content" className="skip-link" onClick={(event) => {
        event.preventDefault()
        const main = document.getElementById('main-content')
        main?.setAttribute('tabindex', '-1')
        main?.focus()
      }}>跳到主要内容</a>
      <HashRouter>{(path) => {
        const route = interviewPath.exec(path)
        const library = topicPath.exec(path)
        const reading = route?.[1] === 'read'
        const card = route && (reading || !route[3]) ? catalog.find((item) => item.id === route[2]) : undefined
        return <>
          <Header settings={settings} showAudio={Boolean(card && !reading)} onSettings={() => setAudioSettingsOpen(true)}
            onMute={() => {
              const next = { ...settings, source: settings.source === 'silent' ? lastSource : 'silent' } as Settings
              if (next.source !== 'silent') unlockSpeech(next)
              persistAudio(next)
            }}
            onSpeed={(speed) => persistAudio({ ...settings, speed })} />
          {path === '/' ? <Home progress={progress} />
            : library ? <TopicLibrary topicId={library[1]} />
            : card ? <InterviewLoader key={`${route?.[1]}/${card.id}`} card={card} reading={reading}>
              {(interview) => reading
                ? <ReadingView interview={interview} topicId={route?.[3]} />
                : <InterviewRoute data={interview} settings={settings} progress={progress}
                  mutateProgress={mutateProgress} audioSettingsOpen={audioSettingsOpen} />}
            </InterviewLoader>
            : <main className="wrap page-state" id="main-content"><h1>找不到这场面试</h1><a className="button primary" href="#/">返回场次</a></main>}
        </>
      }}</HashRouter>
      <footer className="site-footer wrap"><a className="wordmark" href="#/">面试现场</a><span>Java 后端与 AI 应用技术面试</span></footer>
      {audioSettingsOpen && <AudioSettings settings={settings} onClose={() => setAudioSettingsOpen(false)}
        onSave={(next) => { unlockSpeech(next); persistAudio(next); setAudioSettingsOpen(false) }} />}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
