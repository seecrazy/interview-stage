import { useCallback, useEffect, useReducer, useRef, useState, type CSSProperties } from 'react'
import interviewerImage from './assets/interviewer.jpg'
import { nextTurnPauseMs, roundBriefingMs, speechRate, spokenLineMs } from './data/dialogue.mjs'
import candidateImage from './assets/candidate.jpg'
import { questionLabels, recordingUrl, type Interview, type Ownership, type Role } from './data'
import { sourceLabels } from './AudioSettings'
import { createSession, currentTurn, reduceSession, type Line, type Phase } from './session'
import { playLine, unlockSpeech, type Settings, type Source } from './speech'
import { progressFor, type Progress } from './storage'
import type { Completion } from './session'

const portraits = { interviewer: interviewerImage, candidate: candidateImage }
const roleLabels = { interviewer: '面试官', candidate: '候选人' }

export function Portrait({ role }: { role: Role }) {
  return <img className="portrait" src={portraits[role]} alt="" width="96" height="96" />
}

function Waves() {
  return <span className="waves" aria-hidden="true"><i /><i /><i /></span>
}

function Actor({ role, status, label }: { role: Role; status: string; label: string }) {
  return (
    <div className={`actor actor-${role} is-${status}`}>
      <div className="portrait-ring">
        <Portrait role={role} />
        {status === 'thinking' && <span className="thought" aria-hidden="true">•••</span>}
      </div>
      <strong>{roleLabels[role]}</strong>
      <span className="actor-status">{status === 'speaking' && <Waves />}{label}</span>
    </div>
  )
}

function useClock(deadline: number | null, onEnd: () => void) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (deadline === null) return
    setNow(Date.now())
    const update = () => {
      const time = Date.now()
      setNow(time)
      if (time >= deadline) onEnd()
    }
    const interval = window.setInterval(update, 100)
    const timeout = window.setTimeout(update, Math.max(0, deadline - Date.now()))
    return () => {
      window.clearInterval(interval)
      window.clearTimeout(timeout)
    }
  }, [deadline, onEnd])
  return deadline === null ? 0 : Math.max(0, deadline - now)
}

function useCaptions(line: Line | null, isPlaying: boolean, started: boolean, ended: boolean, speed: number) {
  const [length, setLength] = useState(0)
  useEffect(() => {
    setLength(0)
    if (!line || line.byUser || !isPlaying || !started || ended || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const began = performance.now()
    const duration = spokenLineMs(line.text, speechRate(line.role, speed)) * 0.82
    const interval = window.setInterval(() => {
      const length = Math.min(line.text.length, Math.floor(line.text.length * (performance.now() - began) / duration))
      setLength(length)
      if (length === line.text.length) window.clearInterval(interval)
    }, 40)
    return () => window.clearInterval(interval)
  }, [line, isPlaying, started, ended, speed])
  if (!line) return ''
  return isPlaying && !ended && !line.byUser && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? line.text.slice(0, length) : line.text
}

function roleStatus(phase: Phase, role: Role, started: boolean, ended: boolean) {
  if (role === 'interviewer') {
    if (phase === 'asking') {
      if (ended) return ['idle', '已提问']
      return started ? ['speaking', '正在提问'] : ['idle', '准备提问']
    }
    if (phase === 'nodding') return ['nodding', '正在思考追问']
    if (phase === 'waiting') return ['waiting', '等待回答']
    if (phase === 'thinking' || phase.endsWith('-answer')) return ['listening', '正在倾听']
  } else {
    if (phase === 'thinking' || phase === 'waiting') return ['thinking', '正在思考']
    if (phase === 'asking') return ['listening', '正在倾听']
    if (phase === 'user-answer') return ['speaking', '已发言']
    if (phase === 'auto-answer') {
      if (ended) return ['idle', '已作答']
      return started ? ['speaking', '正在作答'] : ['idle', '准备作答']
    }
  }
  return ['idle', '待命']
}

export function Stage({
  interview, entry, startAt, settings, progress, onComplete, onMaster, audioSettingsOpen,
}: {
  interview: Interview
  entry: Ownership
  startAt: number
  settings: Settings
  progress: Progress
  audioSettingsOpen: boolean
  onComplete: (items: Completion[]) => void
  onMaster: (mode: Ownership, id: string) => void
}) {
  const [session, dispatch] = useReducer(reduceSession, undefined, () => createSession(interview, entry, startAt))
  const [draft, setDraft] = useState('')
  const [panel, setPanel] = useState<'review' | 'transcript'>('review')
  const [reviewId, setReviewId] = useState('')
  const [playing, setPlaying] = useState<{ revision: number; source: Source; ended?: boolean }>()
  const [exiting, setExiting] = useState<Line | null>(null)
  const previousLine = useRef<Line | null>(null)
  const [audioNotice, setAudioNotice] = useState('')
  const localFailed = useRef(false)
  const transcript = useRef<HTMLDivElement>(null)
  const questionList = useRef<HTMLOListElement>(null)
  const observerMode = useRef(entry === 'auto')
  const roomTitle = useRef<HTMLHeadingElement>(null)

  const { index, phase, revision, line, ownership, deadline, step, completed } = session
  const { round, question, roundIndex } = session.items[index]
  const isAnswering = phase === 'thinking' || phase === 'waiting'
  const isSpokenPhase = phase === 'asking' || phase === 'auto-answer' || phase === 'user-answer'
  const started = playing?.revision === revision
  const turn = currentTurn(session)

  const advance = useCallback(() => dispatch({ type: 'advance', revision, now: Date.now() }), [revision])
  const roundContinue = useCallback(() => dispatch({ type: 'continue', revision, now: Date.now() }), [revision])
  const expire = useCallback(() => dispatch({ type: 'timeout', revision, now: Date.now() }), [revision])
  const clockRemaining = useClock(deadline, expire)
  const remaining = Math.min(clockRemaining, phase === 'waiting' ? session.waitingLeft : session.timeLeft)
  const canTakeOver = phase === 'auto-answer' && !!(session.timeLeft || session.waitingLeft)
  const handOff = ownership === 'user' && !canTakeOver
  const ended = started && !!playing.ended
  const caption = useCaptions(line, isSpokenPhase, started, ended, settings.speed)

  useEffect(() => {
    observerMode.current = ownership === 'auto'
  }, [ownership])
  useEffect(() => {
    const list = questionList.current
    const current = list?.querySelector<HTMLLIElement>('[data-current="true"]')
    if (!list || !current) return
    const bottom = current.offsetTop + current.offsetHeight
    if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight
  }, [index, panel])

  useEffect(() => roomTitle.current?.focus(), [])
  useEffect(() => setDraft(''), [index, step])
  useEffect(() => {
    setExiting(previousLine.current)
    previousLine.current = line
    const timeout = window.setTimeout(() => setExiting(null), 200)
    return () => window.clearTimeout(timeout)
  }, [line])
  useEffect(() => {
    if (completed.length) onComplete(completed)
  }, [completed, onComplete])
  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight
  }, [panel, session.lines.length])
  useEffect(() => {
    localFailed.current = false
    setAudioNotice('')
  }, [settings.source, settings.endpoint, settings.localProtocol, settings.method, settings.textField, settings.extra])

  useEffect(() => {
    if (phase === 'intro' && ownership === 'auto') {
      const timer = window.setTimeout(roundContinue, roundBriefingMs / settings.speed)
      return () => window.clearTimeout(timer)
    }
    if (phase === 'nodding') {
      const timer = window.setTimeout(advance, nextTurnPauseMs(step < question.followUps.length) / settings.speed)
      return () => window.clearTimeout(timer)
    }
  }, [phase, advance, ownership, roundContinue, settings.speed, question.followUps.length, step])

  useEffect(() => {
    if (!line || !isSpokenPhase || audioSettingsOpen) return
    if (line.byUser && !settings.readAnswer) {
      const timer = window.setTimeout(advance, 760)
      return () => window.clearTimeout(timer)
    }
    let began = performance.now()
    let readingTimer: number | undefined
    setPlaying(undefined)
    const stop = playLine(line.text, line.role, settings, {
      start: (source) => {
        began = performance.now()
        if (source === settings.source || source === 'recorded') setAudioNotice('')
        setPlaying({ revision, source })
      },
      end: () => {
        // Keep fast audio and subtitles on the same observer schedule.
        const additional = spokenLineMs(line.text, speechRate(line.role, settings.speed)) - (performance.now() - began)
        if (!observerMode.current || line.byUser || additional <= 0) {
          advance()
          return
        }
        setPlaying((turn) => turn && { ...turn, ended: true })
        readingTimer = window.setTimeout(advance, additional)
      },
      failure: (source) => {
        if (source === 'local') localFailed.current = true
        setAudioNotice({
          local: '本地 TTS 不可用，已尝试浏览器语音',
          browser: '浏览器中文语音不可用，已使用字幕',
          recorded: '预合成音频不可用，正在尝试其他音源',
        }[source])
      },
    }, {
      useLocal: !localFailed.current,
      recording: line.byUser ? undefined : recordingUrl(line.role, line.text),
    })
    return () => {
      stop()
      window.clearTimeout(readingTimer)
    }
  }, [advance, audioSettingsOpen, isSpokenPhase, line, revision, settings])

  function switchOwnership(value: Ownership) {
    if (value !== ownership || canTakeOver) unlockSpeech(settings)
    dispatch({ type: 'ownership', ownership: value, now: Date.now() })
  }

  const [interviewerStatus, interviewerLabel] = roleStatus(phase, 'interviewer', started, ended)
  const [candidateStatus, candidateLabel] = roleStatus(phase, 'candidate', started, ended)
  const reviewed = session.items.find((item) => item.question.id === reviewId)?.question ?? question
  const finishedIds = new Set(completed.map((item) => item.questionId))
  const modeProgress = progressFor(progress, ownership, interview.id)
  const reviewOpen = phase === 'finished' || finishedIds.has(reviewed.id) || modeProgress.done.includes(reviewed.id)
  const mastered = modeProgress.mastered.includes(reviewed.id)
  const total = Math.round(question.thinkingTime * (step ? 0.6 : 1)) * 1000
  const time = phase === 'waiting' ? 30_000 : total
  const ring = { '--remaining': `${Math.min(100, remaining * 100 / time)}%` } as CSSProperties
  const spoken = isSpokenPhase && !ended && (started || line?.byUser)

  return (
    <main className="room wrap" id="main-content">
      <a className="back-link" href="#/">← 返回场次</a>
      <div className="room-heading">
        <div>
          <p className="room-meta">{interview.company} <span>／</span> {interview.role}</p>
          <h1 ref={roomTitle} tabIndex={-1}>{interview.title}</h1>
        </div>
        {phase !== 'finished' && (
          <div className="room-controls">
            <label className="mode-state"><span />{ownership === 'user' ? '亲自面试' : '旁观学习'}</label>
            <button className="button dark" type="button" onClick={() => switchOwnership(handOff ? 'auto' : 'user')}>
              {handOff ? '交还系统' : '接管作答'}
            </button>
          </div>
        )}
      </div>
      <ol className="rounds" aria-label="面试轮次">
        {interview.rounds.map((entry, i) => (
          <li key={entry.label} className={i === roundIndex ? 'current-round' : ''} aria-current={i === roundIndex ? 'step' : undefined}>
            <span>{i < roundIndex || phase === 'finished' ? '✓' : `0${i + 1}`}</span>{entry.label.split('：')[1]}
          </li>
        ))}
      </ol>

      <div className="room-layout">
        <section className="stage" aria-label="对话舞台">
          <div className="stage-top">
            <span className="live"><i />{phase === 'finished' ? '面试结束' : '模拟面试进行中'}</span>
            <span className="stage-counter">{phase === 'finished' ? session.items.length : index + 1} / {session.items.length} 题</span>
          </div>
          <div className="actors">
            <Actor role="interviewer" status={interviewerStatus} label={interviewerLabel} />
            <span className="stage-divider" aria-hidden="true" />
            <Actor role="candidate" status={candidateStatus} label={candidateLabel} />
          </div>
          <div className="dialogue-area">
            {exiting && exiting.id !== line?.id && phase !== 'intro' && phase !== 'finished' && (
              <div key={exiting.id} className={`bubble bubble-${exiting.role} bubble-exit`} aria-hidden="true">
                <div className="bubble-label">{roleLabels[exiting.role]}</div>
                <div className="bubble-text">{exiting.text}</div>
              </div>
            )}
            {phase === 'intro' && (
              <div className="round-intro">
                <h2>{round.label}</h2>
                <p>{round.intro}</p>
                <button className="button primary" type="button" onClick={roundContinue}>进入本轮 <span aria-hidden="true">→</span></button>
              </div>
            )}
            {phase === 'finished' && (
              <div className="round-intro">
                <h2>本场面试已完成</h2>
                <p>本次完成 {completed.length} 题。可以在复盘面板查看参考答案。</p>
                <a className="button primary" href="#/">返回场次 <span aria-hidden="true">→</span></a>
              </div>
            )}
            {phase !== 'finished' && phase !== 'intro' && line && (
              <div key={line.id} className={`bubble bubble-${line.role} ${line.followUp ? 'bubble-followup' : ''}`}>
                <div className="bubble-label">
                  {roleLabels[line.role]}<span>{line.role === 'interviewer' ? line.followUp ? `追问 ${step}` : questionLabels[question.type] : line.byUser ? '你的回答' : '系统作答'}</span>
                  {spoken && <Waves />}
                </div>
                <div className="bubble-text">
                  <span aria-hidden="true">{isSpokenPhase && !line.byUser && !started ? '正在准备发言…' : caption}</span>
                  <span className="sr-only" role="status">{line.text}</span>
                </div>
              </div>
            )}
          </div>
          <div className="stage-footer">
            <span>{audioNotice || (started ? sourceLabels[playing.source] : sourceLabels[settings.source])}</span>
            {isSpokenPhase && <button className="text-button" type="button" onClick={advance}>跳过发言 <span aria-hidden="true">↠</span></button>}
          </div>
          <div className={`composer-wrap ${isAnswering ? 'composer-open' : ''}`} aria-hidden={!isAnswering}>
            <div className="composer-inner">
              <form className="composer" onSubmit={(event) => {
                event.preventDefault()
                dispatch({ type: 'submit', revision, text: draft })
              }}>
                <div className="composer-head">
                  <span className="timer-ring" style={ring} aria-hidden="true">{Math.ceil(remaining / 1000)}</span>
                  <div><strong>{phase === 'waiting' ? '等待作答' : '你的作答时间'}</strong>
                    <p>{phase === 'waiting' ? '宽限时间结束后，系统将接续当前回答。' : `限时 ${total / 1000} 秒`}</p></div>
                </div>
                <label className="sr-only" htmlFor="answer">你的回答</label>
                <textarea id="answer" rows={3} value={draft} maxLength={4000} disabled={!isAnswering}
                  placeholder="写下你的思路或代码…" onChange={(event) => setDraft(event.target.value)} />
                <div className="composer-actions">
                  <button className="text-button" type="button" disabled={!isAnswering} onClick={() => dispatch({ type: 'delegate', revision, now: Date.now() })}>查看系统作答</button>
                  <button className="button primary" type="submit" disabled={!isAnswering || !draft.trim()}>提交回答 <span aria-hidden="true">→</span></button>
                </div>
              </form>
            </div>
          </div>
        </section>

        <aside className="side-panel" aria-label="面试记录">
          <div className="panel-tabs" aria-label="面试记录视图">
            <button type="button" aria-pressed={panel === 'review'} onClick={() => setPanel('review')}>题目与复盘</button>
            <button type="button" aria-pressed={panel === 'transcript'} onClick={() => setPanel('transcript')}>对话记录</button>
          </div>
          {panel === 'transcript' ? (
            <div className="transcript" ref={transcript} tabIndex={0}>
              {session.lines.length === 0 && <p className="hint">进入本轮后，这里会记录对话。</p>}
              {session.lines.map((item) => (
                <div key={item.id} className="transcript-line"><strong>{roleLabels[item.role]}</strong><p>{item.text}</p></div>
              ))}
            </div>
          ) : (
            <div className="review">
              <span className="small-label">{round.label}</span>
              <ol className="question-list" ref={questionList}>
                {session.items.map(({ question: entry }, i) => (
                  <li key={entry.id} data-current={i === index}>
                    <button type="button" className={entry.id === reviewed.id ? 'selected-question' : ''}
                      disabled={i > index && phase !== 'finished'} onClick={() => setReviewId(entry.id)}>
                      <span>{finishedIds.has(entry.id) ? '✓' : String(i + 1).padStart(2, '0')}</span>
                      {i > index && phase !== 'finished' ? questionLabels[entry.type] : entry.topic}
                      {i === index && phase !== 'finished' && <i aria-label="当前题" />}
                    </button>
                  </li>
                ))}
              </ol>
              {reviewOpen ? (
                <details className="reference">
                  <summary>参考答案</summary>
                  <strong>{reviewed.topic}</strong>
                  <p>{reviewed.referenceAnswer}</p>
                  {reviewed.followUps.map((follow, i) => <div key={follow.question}>
                    <strong>追问 {i + 1} · {follow.question}</strong><p>{follow.referenceAnswer}</p>
                  </div>)}
                </details>
              ) : <p className="hint review-hint">完成本题后可查看参考答案。</p>}
              {reviewOpen && <button className="button outline mastery" type="button" aria-pressed={mastered} onClick={() => onMaster(ownership, reviewed.id)}>
                {mastered ? '✓ 已掌握' : '标记为已掌握'}
              </button>}
            </div>
          )}
        </aside>
      </div>
      {isAnswering && <span className="sr-only" role="status">{phase === 'waiting' ? '答题时间已到，进入 30 秒宽限。' : turn.question}</span>}
    </main>
  )
}
