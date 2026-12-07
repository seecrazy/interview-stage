import { useEffect, type MouseEvent } from 'react'
import { questionLabels, type Interview, type Question } from './data'
import { readingDemos } from './data/reading-demos.mjs'
import { TechnicalAnimation } from './TechnicalAnimation'

function jumpToTopic(id: string) {
  const heading = document.getElementById(`topic-${id}`)
  heading?.focus({ preventScroll: true })
  heading?.scrollIntoView({ block: 'start' })
  return Boolean(heading)
}

function Contents({ interview, topicId }: { interview: Interview; topicId?: string }) {
  function navigate(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const drawer = event.currentTarget.closest('details')
    if (drawer) drawer.open = false
    if (topicId === id) {
      event.preventDefault()
      jumpToTopic(id)
    }
  }

  return <nav aria-label="文档目录">
    {interview.rounds.map((round) => <div className="contents-round" key={round.roundType}>
      <p>{round.label}</p>
      <ul>
        {round.questions.map((question) => <li key={question.id}>
          <a href={`#/read/${interview.id}/${question.id}`} aria-current={topicId === question.id ? 'location' : undefined}
            onClick={(event) => navigate(event, question.id)}>
            <span>{question.seq}</span>{question.topic}
          </a>
        </li>)}
      </ul>
    </div>)}
  </nav>
}

function Topic({ question }: { question: Question }) {
  const steps = readingDemos[question.id]
  const headingId = `topic-${question.id}`
  return (
    <section className="reading-topic" aria-labelledby={headingId}>
      <p className="reading-topic-meta">第 {question.seq} 题 <span>·</span> {questionLabels[question.type]}</p>
      <h3 id={headingId} tabIndex={-1}>{question.topic}</h3>
      <p className="reading-prompt">{question.question}</p>
      <h4>解题思路</h4>
      <p>{question.referenceAnswer}</p>
      {steps && <TechnicalAnimation steps={steps} />}
      {question.followUps.length > 0 && <details className="reading-followups">
        <summary>追问与解析 <span>{question.followUps.length} 题</span></summary>
        <ol>
          {question.followUps.map((turn) => <li key={turn.question}>
            <h4>{turn.question}</h4>
            <p>{turn.referenceAnswer}</p>
          </li>)}
        </ol>
      </details>}
    </section>
  )
}

export function ReadingView({ interview, topicId }: { interview: Interview; topicId?: string }) {
  const demoCount = interview.rounds.reduce((count, round) =>
    count + round.questions.filter((question) => readingDemos[question.id]).length, 0)

  useEffect(() => {
    if (!topicId || !jumpToTopic(topicId)) window.scrollTo(0, 0)
  }, [interview, topicId])

  return (
    <main className="wrap reading" id="main-content">
      <header className="reading-header">
        <a href="#/" className="back-link">← 返回场次</a>
        <p className="room-meta">{interview.company}{interview.group !== 'ai' && <><span> ／ </span>{interview.role}</>}</p>
        <h1>{interview.title}</h1>
        <div className="reading-header-actions">
          <p>{interview.roundCount} 轮 <span>·</span> {interview.questionCount} 题 <span>·</span> {demoCount} 个动画演示</p>
          <a className="button outline" href={`#/interview/${interview.id}`}>进入模拟面试 <span aria-hidden="true">↗</span></a>
        </div>
      </header>
      <div className="reading-layout">
        <aside className="reading-sidebar">
          <h2>文档目录</h2>
          <Contents interview={interview} topicId={topicId} />
        </aside>
        <details className="reading-mobile-contents">
          <summary>文档目录</summary>
          <Contents interview={interview} topicId={topicId} />
        </details>
        <article className="reading-article" aria-label="阅读文档">
          {interview.rounds.map((round) => <section className="reading-round" key={round.roundType}>
            <h2>{round.label}</h2>
            {round.questions.map((question) => <Topic key={question.id} question={question} />)}
          </section>)}
        </article>
      </div>
    </main>
  )
}
