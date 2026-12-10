import { useEffect, useState } from 'react'
import { type FollowUp, type Interview, type InterviewCard } from './data'
import { answerParagraphs, candidateReply, interviewerQuestion } from './data/dialogue.mjs'
import topics from './data/generated/reading-topics.json'
import { readingCases, readingFollowUps, type ReadingCase } from './data/reading-cases.mjs'
import { readingCopy } from './data/reading-copy.mjs'
import { readingDepth } from './data/reading-depth.mjs'
import { readingDemos } from './data/reading-demos.mjs'
import { followUpNotes, scaleExamples, scaleQuestion } from './data/reading-followups.mjs'
import { sceneEngineering } from './data/scene-engineering.mjs'
import { sceneExperiments, type ExperimentResult } from './data/scene-experiments.mjs'
import { scenePractice } from './data/scene-practice.mjs'
import { sceneReading } from './data/scene-reading.mjs'
import { TechnicalAnimation } from './TechnicalAnimation'

export const topicLabels = new Map(topics.map(({ id, topic }) => [id, topic]))

function CaseWalkthrough({ id, walkthrough }: { id: string; walkthrough: ReadingCase }) {
  const headingId = `evidence-${id}`
  return (
    <section className="reading-case" aria-labelledby={headingId}>
      <h2 id={headingId}>{walkthrough.title}</h2>
      <ol className="case-steps">
        {walkthrough.steps.map((step, index) => <li key={step.question}>
          <details className="case-step" open={index === 0}>
            <summary>{step.question}</summary>
            <pre className="case-evidence">{step.evidence}</pre>
            <details className="case-analysis">
              <summary>查看分析</summary>
              {step.answer.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </details>
          </details>
        </li>)}
      </ol>
      <details className="case-checks">
        <summary>回归怎么验</summary>
        <ul>{walkthrough.checks.map((check) => <li key={check}>{check}</li>)}</ul>
      </details>
    </section>
  )
}

function TopicAnswer({ id, followUps, sharedTopics = [], interview }: {
  id: string
  followUps: FollowUp[]
  sharedTopics?: string[]
  interview?: InterviewCard
}) {
  const animation = readingDemos[id]
  const walkthrough = readingCases[id]
  const expandedFollowUp = readingFollowUps[id]
  const [title, setup, ...explanation] = readingCopy[id]
  const [conclusion, application, example] = readingDepth[id]

  useEffect(() => {
    window.scrollTo(0, 0)
    document.getElementById(`topic-${id}`)?.focus({ preventScroll: true })
  }, [id])

  return (
    <main className="wrap reading" id="main-content">
      <header className="reading-header">
        <div className="reading-links">
          <a href={interview ? `#/read/${interview.id}` : '#/topics'} className="back-link">{interview ? '← 返回本场' : '← 返回题解库'}</a>
          {interview && <a className="back-link" href="#/topics">题解库</a>}
        </div>
        <p className="room-meta">{topicLabels.get(id)}</p>
        <h1 id={`topic-${id}`} tabIndex={-1}>{title}</h1>
      </header>
      <article className="reading-topic reading-answer" aria-label="完整题解">
        <p className="reading-prompt">{setup}</p>
        <p className="reading-conclusion">{conclusion}</p>
        {example && <pre className="case-evidence reading-example"><code>{example}</code></pre>}
        <p className="reading-validation">{application}</p>
        <details className="reading-followups reading-mechanism">
          <summary>机制与适用边界</summary>
          <div className="reading-explanation">{explanation.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div>
        </details>
        {animation && <TechnicalAnimation steps={animation} />}
        {walkthrough && <CaseWalkthrough id={id} walkthrough={walkthrough} />}
        {followUps.length > 0 && <details className="reading-followups">
          <summary>追问与解析 <span>{followUps.length} 题</span></summary>
          <ol>
            {followUps.map((turn) => {
              const expanded = expandedFollowUp?.question === turn.question ? expandedFollowUp : undefined
              const [, practice] = followUpNotes[turn.question]
              const validation = turn.question === scaleQuestion ? scaleExamples[id] : practice
              return <li key={JSON.stringify([turn.question, turn.referenceAnswer])}>
                <h2>{interviewerQuestion(turn)}</h2>
                {(expanded?.answer ?? answerParagraphs(candidateReply(turn))).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
                <p className="reading-validation">{validation}</p>
                {expanded && <p><a className="reading-case-link" href={`#/topics/${expanded.caseId}`}>用一条错答逐步练习 →</a></p>}
              </li>
            })}
          </ol>
        </details>}
        {sharedTopics.length > 0 && <nav className="scene-related" aria-label="共用追问">
          <h2>共用追问</h2>
          <ul>{sharedTopics.map(topicId => <li key={topicId}>
            <a href={`#/topics/${topicId}`}>{topicLabels.get(topicId)} <span aria-hidden="true">↗</span></a>
          </li>)}</ul>
        </nav>}
      </article>
    </main>
  )
}

export function TopicLibrary({ topicId }: { topicId?: string }) {
  const [query, setQuery] = useState('')
  if (topicId) {
    const topic = topics.find(({ id }) => id === topicId)
    return topic ? <TopicAnswer key={topic.id} id={topic.id} followUps={topic.followUps} sharedTopics={topic.sharedTopics} />
      : <main className="wrap page-state" id="main-content"><h1>找不到这道题</h1><a className="button outline" href="#/topics">返回题解库</a></main>
  }

  const normalized = query.trim().toLowerCase()
  const results = topics.filter(({ id, topic }) => `${id} ${topic} ${readingCopy[id][0]}`.toLowerCase().includes(normalized))
  return (
    <main className="wrap reading" id="main-content">
      <header className="reading-header">
        <a href="#/" className="back-link">← 返回场次</a>
        <h1>题解库</h1>
        <label className="topic-search">
          <span className="sr-only">搜索题解</span>
          <input type="search" value={query} placeholder="搜索 Redis、支付、RAG、SSE…" onChange={event => setQuery(event.target.value)} />
        </label>
        <p className="topic-result-count" role="status">{results.length} 道题解</p>
      </header>
      <ul className="topic-results">
        {results.map(({ id, topic }) => <li key={id}>
          <a href={`#/topics/${id}`}><span>{topic}</span><strong>{readingCopy[id][0]}</strong></a>
        </li>)}
      </ul>
    </main>
  )
}

function SceneExperiment({ run }: { run: (guarded: boolean) => ExperimentResult }) {
  const [results, setResults] = useState<ExperimentResult[]>()
  return (
    <section className="scene-technical" aria-label="对照实验">
      <h2>用同一组输入跑两遍</h2>
      <p>浏览器里执行的简化模型，比较两种实现的结果。</p>
      <button className="button outline" type="button" onClick={() => setResults([run(false), run(true)])}>
        {results ? '重新运行反例' : '运行反例'}
      </button>
      <div className="experiment-results" aria-live="polite">
        {results?.map(({ lines, passed }, index) => (
          <div key={index}>
            <h3>{index === 0 ? '错误实现' : '修复实现'} · {passed ? '通过' : '未通过'}</h3>
            <pre className="case-evidence">{lines.join('\n')}</pre>
          </div>
        ))}
      </div>
    </section>
  )
}

export function ReadingView({ interview, topicId }: { interview: Interview; topicId?: string }) {
  const scenario = sceneReading(interview.id)
  const engineering = sceneEngineering[interview.id]
  const practice = scenePractice[interview.id]
  const experiment = sceneExperiments[interview.id]
  const oldChapter = topicId?.startsWith('chapter-') ? topicId : undefined
  const legacyQuestion = topicId && !oldChapter
    ? interview.rounds.flatMap(({ questions }) => questions).find(({ id }) => id === topicId)
    : undefined

  useEffect(() => {
    if (legacyQuestion || !topicId) return
    const heading = oldChapter ? document.getElementById(oldChapter) : null
    if (heading) {
      heading.focus({ preventScroll: true })
      heading.scrollIntoView({ block: 'start' })
    } else window.scrollTo(0, 0)
  }, [legacyQuestion, oldChapter, topicId])

  if (legacyQuestion) {
    return <TopicAnswer key={legacyQuestion.id} id={legacyQuestion.id} followUps={legacyQuestion.followUps} interview={interview} />
  }
  if (!scenario || !engineering) return <main className="wrap page-state" id="main-content">
    <h1>找不到这场的阅读文档</h1>
    <a className="button outline" href="#/topics">打开题解库</a>
  </main>
  const [engineeringTitle, artifact, reasoning, counterexample] = engineering

  return (
    <main className="wrap reading" id="main-content">
      <header className="reading-header">
        <div className="reading-links"><a href="#/" className="back-link">← 返回场次</a><a href="#/topics" className="back-link">题解库</a></div>
        <p className="room-meta">{interview.company}{interview.group !== 'ai' && <><span> ／ </span>{interview.role}</>}</p>
        <h1>{interview.title}</h1>
        <a className="button outline" href={`#/interview/${interview.id}`}>进入模拟面试 <span aria-hidden="true">↗</span></a>
      </header>
      <article className="reading-topic reading-answer" aria-label="场景精读">
        <h2>怎么处理</h2>
        <p>{scenario.decision}</p>
        <h2>现场记录</h2>
        <pre className="case-evidence">{scenario.evidence}</pre>
        <section className="scene-technical" aria-labelledby="scene-engineering-title">
          <h2 id="scene-engineering-title">中级 · 实现与验证</h2>
          <h3>{engineeringTitle}</h3>
          <p>{practice.exercise}</p>
          {practice.sample && <>
            <h3>练习样本</h3>
            <pre className="case-evidence reading-example"><code>{practice.sample}</code></pre>
            <details className="case-analysis" key={interview.id}>
              <summary>核对样本结果</summary>
              <p>{practice.sampleAnswer}</p>
            </details>
          </>}
          <p>{reasoning}</p>
          <pre className="case-evidence reading-example"><code>{artifact}</code></pre>
          <h3>反例</h3>
          <p>{counterexample}</p>
        </section>
        {experiment && <SceneExperiment key={interview.id} run={experiment} />}
        <h2>如何验收</h2>
        <p>{scenario.check}</p>
        <section className="scene-technical" aria-labelledby="scene-tradeoff-title">
          <h2 id="scene-tradeoff-title">高级 · 方案取舍</h2>
          <p>{practice.tradeoff}</p>
          <details className="case-analysis" key={interview.id}>
            <summary>查看取舍依据</summary>
            <p>{practice.discussion}</p>
          </details>
        </section>
        <nav className="scene-related" aria-label="相关题解">
          <h2>相关题解</h2>
          <ul>{scenario.topicIds.map(id => <li key={id}><a href={`#/topics/${id}`}>{topicLabels.get(id)} <span aria-hidden="true">↗</span></a></li>)}</ul>
        </nav>
      </article>
      <details className="scene-question-index reading-answer" open={Boolean(oldChapter)}>
        <summary>本场模拟题单 <span>{interview.questionCount} 题</span></summary>
        {interview.rounds.map(round => <section className="question-index-round" key={round.roundType}>
          <h2>{round.label}</h2>
          {round.chapters.map(chapter => <div className="question-index-chapter" key={chapter.id}>
            <h3 id={`chapter-${chapter.id}`} tabIndex={-1}>{chapter.title}</h3>
            <ul>{chapter.questionIds.map(id => <li key={id}><a href={`#/read/${interview.id}/${id}`}>{topicLabels.get(id)}</a></li>)}</ul>
          </div>)}
        </section>)}
      </details>
    </main>
  )
}
