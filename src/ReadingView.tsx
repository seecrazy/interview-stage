import { useEffect, type MouseEvent } from 'react'
import { type Chapter, type Interview, type Question, type Round } from './data'
import { readingCases, readingFollowUps, type ReadingCase } from './data/reading-cases.mjs'
import { readingCopy } from './data/reading-copy.mjs'
import { readingDepth } from './data/reading-depth.mjs'
import { readingDemos } from './data/reading-demos.mjs'
import { followUpNotes, scaleExamples, scaleQuestion } from './data/reading-followups.mjs'
import { TechnicalAnimation } from './TechnicalAnimation'

function jumpToSection(id: string) {
  const heading = document.getElementById(id.startsWith('chapter-') ? id : `topic-${id}`)
  heading?.focus({ preventScroll: true })
  heading?.scrollIntoView({ block: 'start' })
  return Boolean(heading)
}

type ReadingRound = Pick<Round, 'roundType' | 'label'> & { chapters: (Chapter & { questions: Question[] })[] }

function Contents({ rounds, interviewId, topicId }: { rounds: ReadingRound[]; interviewId: string; topicId?: string }) {
  function navigate(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const drawer = event.currentTarget.closest('details')
    if (drawer) drawer.open = false
    if (topicId === id) {
      event.preventDefault()
      jumpToSection(id)
    }
  }

  return <nav aria-label="文档目录">
    {rounds.map((round) => <div className="contents-round" key={round.roundType}>
      <p className="contents-round-title">{round.label}</p>
      {round.chapters.map((chapter) => <div className="contents-chapter" key={chapter.id}>
        <a className="contents-chapter-link" href={`#/read/${interviewId}/chapter-${chapter.id}`}
          aria-current={topicId === `chapter-${chapter.id}` ? 'location' : undefined}
          onClick={(event) => navigate(event, `chapter-${chapter.id}`)}>{chapter.title}</a>
        <ul>
          {chapter.questions.map((question) => <li key={question.id}>
            <a href={`#/read/${interviewId}/${question.id}`} aria-current={topicId === question.id ? 'location' : undefined}
              onClick={(event) => navigate(event, question.id)}>
              <span>{question.seq}</span>{question.topic}
            </a>
          </li>)}
        </ul>
      </div>)}
    </div>)}
  </nav>
}

function answerParagraphs(answer: string) {
  const sentences = answer.split(/(?<=。)(?=[\p{Script=Han}A-Z0-9])/u)
  const paragraphs: string[] = []
  for (const sentence of sentences) {
    const previous = paragraphs.at(-1)
    if (previous && previous.length < 85) paragraphs[paragraphs.length - 1] += sentence
    else paragraphs.push(sentence)
  }
  return paragraphs
}

function CaseWalkthrough({ id, walkthrough }: { id: string; walkthrough: ReadingCase }) {
  const headingId = `evidence-${id}`
  return (
    <section className="reading-case" aria-labelledby={headingId}>
      <h5 id={headingId}>{walkthrough.title}</h5>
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

function Topic({ question, interviewId }: { question: Question; interviewId: string }) {
  const steps = readingDemos[question.id]
  const walkthrough = readingCases[question.id]
  const expandedFollowUp = readingFollowUps[question.id]
  const [title, setup, ...explanation] = readingCopy[question.id]
  const [conclusion, application, example] = readingDepth[question.id]
  const headingId = `topic-${question.id}`
  return (
    <section className="reading-topic" aria-labelledby={headingId}>
      <p className="reading-topic-meta">第 {question.seq} 题 <span>·</span> {question.topic}</p>
      <h4 id={headingId} tabIndex={-1}>{title}</h4>
      <p className="reading-prompt">{setup}</p>
      <p className="reading-conclusion">{conclusion}</p>
      {example && <pre className="case-evidence reading-example"><code>{example}</code></pre>}
      <div className="reading-explanation">{explanation.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div>
      <p className="reading-validation">{application}</p>
      {steps && <TechnicalAnimation steps={steps} />}
      {walkthrough && <CaseWalkthrough id={question.id} walkthrough={walkthrough} />}
      {question.followUps.length > 0 && <details className="reading-followups">
        <summary>追问与解析 <span>{question.followUps.length} 题</span></summary>
        <ol>
          {question.followUps.map((turn) => {
            const expanded = expandedFollowUp?.question === turn.question ? expandedFollowUp : undefined
            const [followUp, practice] = followUpNotes[turn.question]
            const validation = turn.question === scaleQuestion ? scaleExamples[question.id] : practice
            return <li key={turn.question}>
              <h5>{followUp}</h5>
              {(expanded?.answer ?? answerParagraphs(turn.referenceAnswer)).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              <p className="reading-validation">{validation}</p>
              {expanded && <p><a className="reading-case-link" href={`#/read/${interviewId}/${expanded.caseId}`}>用一条错答逐步练习 →</a></p>}
            </li>
          })}
        </ol>
      </details>}
    </section>
  )
}

export function ReadingView({ interview, topicId }: { interview: Interview; topicId?: string }) {
  const demoCount = interview.rounds.reduce((count, round) =>
    count + round.questions.filter((question) => readingDemos[question.id]).length, 0)
  const rounds = interview.rounds.map((round): ReadingRound => ({
    ...round,
    chapters: round.chapters.map((chapter) => ({
      ...chapter,
      questions: round.questions.filter(({ id }) => chapter.questionIds.includes(id)),
    })),
  }))

  useEffect(() => {
    if (!topicId || !jumpToSection(topicId)) window.scrollTo(0, 0)
  }, [interview, topicId])

  return (
    <main className="wrap reading" id="main-content">
      <header className="reading-header">
        <a href="#/" className="back-link">← 返回场次</a>
        <p className="room-meta">{interview.company}{interview.group !== 'ai' && <><span> ／ </span>{interview.role}</>}</p>
        <h1>{interview.title}</h1>
        <p className="interview-opening">{interview.opening}</p>
        <div className="reading-header-actions">
          <p>{interview.roundCount} 轮 <span>·</span> {interview.questionCount} 题 <span>·</span> {demoCount} 个动画演示</p>
          <a className="button outline" href={`#/interview/${interview.id}`}>进入模拟面试 <span aria-hidden="true">↗</span></a>
        </div>
      </header>
      <div className="reading-layout">
        <aside className="reading-sidebar">
          <h2>文档目录</h2>
          <Contents rounds={rounds} interviewId={interview.id} topicId={topicId} />
        </aside>
        <details className="reading-mobile-contents">
          <summary>文档目录</summary>
          <Contents rounds={rounds} interviewId={interview.id} topicId={topicId} />
        </details>
        <article className="reading-article" aria-label="阅读文档">
          {rounds.map((round) => <section className="reading-round" key={round.roundType}>
            <h2>{round.label}</h2>
            {round.chapters.map((chapter) => <section className="reading-chapter" key={chapter.id}>
              <h3 id={`chapter-${chapter.id}`} tabIndex={-1}>{chapter.title}</h3>
              <p>{chapter.intro}</p>
              {chapter.questions.map((question) => <Topic key={question.id} question={question} interviewId={interview.id} />)}
            </section>)}
          </section>)}
        </article>
      </div>
    </main>
  )
}
