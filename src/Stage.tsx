import { useCallback, useEffect, useReducer, useRef, useState, type CSSProperties } from 'react'
import interviewerImage from './assets/interviewer.jpg'
import { answerParagraphs, candidateReply, interviewerQuestion, nextTurnPauseMs, roundBriefingMs, speechRate, spokenLineMs } from './data/dialogue.mjs'
import candidateImage from './assets/candidate.jpg'
import { questionLabels, recordingUrl, type Interview, type Ownership, type Role } from './data'
import { sourceLabels } from './AudioSettings'
import { createSession, currentTurn, reduceSession, type Line, type Phase } from './session'
import { PlaybackClock } from './playback-clock'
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

function usePlaybackTime(clock: PlaybackClock, active: boolean) {
  const [, setNow] = useState(0)
  useEffect(() => {
    if (!active) return
    const interval = window.setInterval(() => setNow(clock.now()), 40)
    return () => window.clearInterval(interval)
  }, [clock, active])
  return clock.now()
}

function visibleCaption(line: Line | null, elapsed: number | null, speed: number) {
  if (!line) return ''
  if (elapsed === null || line.byUser || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return line.text
  const duration = spokenLineMs(line.text, speechRate(line.role, speed)) * 0.82
  const length = Math.max(0, Math.floor(line.text.length * elapsed / duration))
  return line.text.slice(0, length)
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
  const [clock] = useState(() => new PlaybackClock())
  const [session, dispatch] = useReducer(reduceSession, undefined, () => createSession(interview, entry, startAt))
  const [draft, setDraft] = useState('')
  const [panel, setPanel] = useState<'review' | 'transcript'>('review')
  const [reviewId, setReviewId] = useState('')
  const [playing, setPlaying] = useState<{ revision: number; source: Source; began: number; ended?: boolean }>()
  const [exiting, setExiting] = useState<Line | null>(null)
  const previousLine = useRef<Line | null>(null)
  const [audioNotice, setAudioNotice] = useState('')
  const localFailed = useRef(false)
  const transcript = useRef<HTMLDivElement>(null)
  const questionList = useRef<HTMLOListElement>(null)
  const observerMode = useRef(entry === 'auto')
  const roomTitle = useRef<HTMLHeadingElement>(null)

  const { index, phase, revision, line, ownership, deadline, step, completed, paused } = session
  const { round, question, roundIndex } = session.items[index]
  const chapter = round.chapters.find(({ questionIds }) => questionIds.includes(question.id))
  const isAnswering = phase === 'thinking' || phase === 'waiting'
  const isSpokenPhase = phase === 'asking' || phase === 'auto-answer' || phase === 'user-answer'
  const started = playing?.revision === revision
  const turn = currentTurn(session)

  const advance = useCallback(() => dispatch({ type: 'advance', revision, now: clock.now() }), [clock, revision])
  const roundContinue = useCallback(() => dispatch({ type: 'continue', revision, now: clock.now() }), [clock, revision])
  const expire = useCallback(() => dispatch({ type: 'timeout', revision, now: clock.now() }), [clock, revision])
  const ended = started && !!playing.ended
  const activeCaption = started && !ended && isSpokenPhase && !line?.byUser
  const now = usePlaybackTime(clock, !paused && (deadline !== null || activeCaption))
  const clockRemaining = deadline === null ? 0 : Math.max(0, deadline - now)
  const remaining = Math.min(clockRemaining, phase === 'waiting' ? session.waitingLeft : session.timeLeft)
  const canTakeOver = phase === 'auto-answer' && !!(session.timeLeft || session.waitingLeft)
  const handOff = ownership === 'user' && !canTakeOver
  const caption = visibleCaption(line, activeCaption ? now - playing.began : null, settings.speed)

  useEffect(() => {
    if (deadline !== null) return clock.after(deadline - clock.now(), expire)
  }, [clock, deadline, expire])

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
    return clock.after(200, () => setExiting(null))
  }, [clock, line])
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
      return clock.after(roundBriefingMs / settings.speed, roundContinue)
    }
    if (phase === 'nodding') {
      return clock.after(nextTurnPauseMs(step < question.followUps.length) / settings.speed, advance)
    }
  }, [clock, phase, advance, ownership, roundContinue, settings.speed, question.followUps.length, step])

  useEffect(() => {
    if (!line || !isSpokenPhase || audioSettingsOpen) return
    if (line.byUser && !settings.readAnswer) {
      return clock.after(760, advance)
    }
    let began = clock.now()
    let cancelReadingTimer = () => {}
    setPlaying(undefined)
    const stop = playLine(line.text, line.role, settings, {
      start: (source) => {
        began = clock.now()
        if (source === settings.source || source === 'recorded') setAudioNotice('')
        setPlaying({ revision, source, began })
      },
      end: () => {
        // Keep fast audio and subtitles on the same observer schedule.
        const additional = spokenLineMs(line.text, speechRate(line.role, settings.speed)) - (clock.now() - began)
        if (!observerMode.current || line.byUser || additional <= 0) {
          advance()
          return
        }
        setPlaying((turn) => turn && { ...turn, ended: true })
        cancelReadingTimer = clock.after(additional, advance)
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
      clock,
      useLocal: !localFailed.current,
      recording: line.byUser ? undefined : recordingUrl(line.role, line.text),
    })
    return () => {
      stop()
      cancelReadingTimer()
    }
  }, [advance, audioSettingsOpen, clock, isSpokenPhase, line, revision, settings])

  function switchOwnership(value: Ownership) {
    if (value !== ownership || canTakeOver) unlockSpeech(settings)
    dispatch({ type: 'ownership', ownership: value, now: clock.now() })
  }

  function togglePause() {
    if (clock.paused) {
      dispatch({ type: 'resume' })
      clock.resume()
    } else {
      clock.pause()
      dispatch({ type: 'pause' })
    }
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
            <button className={`button ${paused ? 'primary' : 'outline'}`} type="button" onClick={togglePause}>
              {paused ? '继续面试' : '暂停面试'}
            </button>
            <button className="button dark" type="button" disabled={paused} onClick={() => switchOwnership(handOff ? 'auto' : 'user')}>
              {handOff ? '交还系统' : '接管作答'}
            </button>
          </div>
        )}
      </div>
      <ol className="rounds" aria-label="面试轮次">
        {interview.rounds.map((entry, i) => (
          <li key={entry.label} className={i === roundIndex ? 'current-round' : ''} aria-current={i === roundIndex ? 'step' : undefined}>
            <span>{i < roundIndex || phase === 'finished' ? '✓' : `0${i + 1}`}</span>{entry.label.split(' · ')[1]}
          </li>
        ))}
      </ol>

      <div className="room-layout">
        <section className="stage" aria-label="对话舞台" data-paused={paused}>
          <div className="stage-top">
            <span className="live" role="status"><i />{phase === 'finished' ? '面试结束' : paused ? '面试已暂停' : '模拟面试进行中'}</span>
            <span className="stage-counter">{phase === 'finished' ? session.items.length : index + 1} / {session.items.length} 题</span>
          </div>
          {phase !== 'intro' && phase !== 'finished' && chapter && (
            <div className="stage-chapter">
              <strong>{chapter.title}</strong>
              {chapter.questionIds[0] === question.id && chapter.id !== 'opening' && <p>{chapter.intro}</p>}
            </div>
          )}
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
                <button className="button primary" type="button" disabled={paused} onClick={roundContinue}>进入本轮 <span aria-hidden="true">→</span></button>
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
            {isSpokenPhase && <button className="text-button" type="button" disabled={paused} onClick={advance}>跳过发言 <span aria-hidden="true">↠</span></button>}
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
                  <button className="text-button" type="button" disabled={!isAnswering || paused} onClick={() => dispatch({ type: 'delegate', revision, now: clock.now() })}>查看系统作答</button>
                  <button className="button primary" type="submit" disabled={!isAnswering || paused || !draft.trim()}>提交回答 <span aria-hidden="true">→</span></button>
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
                  <strong>{interviewerQuestion(reviewed)}</strong>
                  {answerParagraphs(candidateReply(reviewed)).map(paragraph => <p key={paragraph}>{paragraph}</p>)}
                  {reviewed.followUps.map((follow, i) => <div key={follow.question}>
                    <strong>追问 {i + 1} · {interviewerQuestion(follow)}</strong>
                    {answerParagraphs(candidateReply(follow)).map(paragraph => <p key={paragraph}>{paragraph}</p>)}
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
      {isAnswering && <span className="sr-only" role="status">{phase === 'waiting' ? '答题时间已到，进入 30 秒宽限。' : interviewerQuestion(turn)}</span>}
    </main>
  )
}
