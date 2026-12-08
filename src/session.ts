import type { FollowUp, Interview, Ownership, Question, Role, Round } from './data'
import { candidateReply, interviewerQuestion } from './data/dialogue.mjs'

export type Phase = 'intro' | 'asking' | 'thinking' | 'waiting' | 'auto-answer' | 'user-answer' | 'nodding' | 'finished'
export type Item = { round: Round; question: Question; roundIndex: number }
export type Line = { id: number; role: Role; text: string; followUp: boolean; byUser?: boolean }
export type Credit = { user: boolean; auto: boolean; fullyObserved: boolean }
export type Completion = { questionId: string; credit: Credit }

export type Session = {
  items: Item[]
  index: number
  step: number
  revision: number
  phase: Phase
  paused: boolean
  ownership: Ownership
  timeLeft: number
  waitingLeft: number
  deadline: number | null
  credit: Credit
  line: Line | null
  lines: Line[]
  completed: Completion[]
}

type Action =
  | { type: 'continue' | 'advance' | 'timeout' | 'delegate'; revision: number; now: number }
  | { type: 'pause' } | { type: 'resume' }
  | { type: 'ownership'; ownership: Ownership; now: number }
  | { type: 'submit'; revision: number; text: string }

const emptyCredit = (): Credit => ({ user: false, auto: false, fullyObserved: true })

export function createSession(interview: Interview, ownership: Ownership, startAt: number): Session {
  const items = interview.rounds.flatMap((round, roundIndex) =>
    round.questions.map((question) => ({ round, question, roundIndex })))
  return {
    items, index: startAt, step: 0, revision: 0, phase: 'intro', paused: false, ownership,
    timeLeft: items[startAt].question.thinkingTime * 1000,
    waitingLeft: 30_000, deadline: null, credit: emptyCredit(), line: null, lines: [], completed: [],
  }
}

export function currentTurn(session: Session): FollowUp {
  const question = session.items[session.index].question
  return session.step === 0 ? question : question.followUps[session.step - 1]
}

function phase(session: Session, next: Phase, deadline: number | null = null): Session {
  return { ...session, phase: next, deadline, revision: session.revision + 1 }
}

function speak(session: Session, next: Phase, role: Role, text: string): Session {
  const updated = phase(session, next)
  const line: Line = {
    id: updated.revision, role, text, followUp: session.step > 0,
    ...(next === 'user-answer' ? { byUser: true } : {}),
  }
  return { ...updated, line, lines: [...session.lines, line] }
}

function ask(session: Session) {
  const thinkingTime = session.items[session.index].question.thinkingTime
  const timeLeft = Math.round(thinkingTime * (session.step === 0 ? 1 : 0.6)) * 1000
  return speak({ ...session, timeLeft, waitingLeft: 30_000 }, 'asking', 'interviewer', interviewerQuestion(currentTurn(session)))
}

function autoAnswer(session: Session) {
  const turn = currentTurn(session)
  return speak(session, 'auto-answer', 'candidate', candidateReply(turn))
}

function promptForReply(session: Session, now: number) {
  if (session.ownership === 'auto') return autoAnswer(session)
  if (session.timeLeft > 0) return phase(session, 'thinking', now + session.timeLeft)
  if (session.waitingLeft > 0) return phase(session, 'waiting', now + session.waitingLeft)
  return autoAnswer(session)
}

function answerCompleted(session: Session) {
  const user = session.phase === 'user-answer'
  const credit = {
    user: session.credit.user || user,
    auto: session.credit.auto || !user,
    fullyObserved: session.credit.fullyObserved && !user,
  }
  return phase({ ...session, credit }, 'nodding')
}

function nextTurn(session: Session) {
  const { question, roundIndex } = session.items[session.index]
  if (session.step < question.followUps.length) return ask({ ...session, step: session.step + 1 })
  const completed = [...session.completed, { questionId: question.id, credit: session.credit }]
  const index = session.index + 1
  if (index === session.items.length) return phase({ ...session, completed }, 'finished')
  const next = { ...session, index, completed, step: 0, credit: emptyCredit() }
  if (next.items[index].roundIndex !== roundIndex) return phase({ ...next, line: null }, 'intro')
  return ask(next)
}

function delegate(session: Session, now: number): Session {
  const remaining = Math.max(0, (session.deadline ?? now) - now)
  if (session.phase === 'thinking') return autoAnswer({ ...session, timeLeft: remaining })
  if (session.phase === 'waiting') return autoAnswer({ ...session, timeLeft: 0, waitingLeft: remaining })
  return session
}

export function reduceSession(session: Session, action: Action): Session {
  if (session.phase === 'finished') return session
  if (action.type === 'pause' || action.type === 'resume') {
    const paused = action.type === 'pause'
    return session.paused === paused ? session : { ...session, paused }
  }
  if (session.paused) return session
  if (action.type === 'ownership') {
    if (session.phase === 'auto-answer' && action.ownership === 'user') {
      const next = { ...session, ownership: 'user' as const }
      if (!session.timeLeft && !session.waitingLeft) return next
      const lines = session.lines.slice(0, -1)
      return promptForReply({ ...next, lines, line: lines.at(-1) ?? null }, action.now)
    }
    if (session.ownership === action.ownership) return session
    const next = { ...session, ownership: action.ownership }
    return action.ownership === 'auto' ? delegate(next, action.now) : next
  }

  if (session.revision !== action.revision) return session
  switch (action.type) {
    case 'continue':
      return session.phase === 'intro' ? ask(session) : session
    case 'submit': {
      const text = action.text.trim()
      return text && (session.phase === 'thinking' || session.phase === 'waiting')
        ? speak(session, 'user-answer', 'candidate', text) : session
    }
    case 'delegate':
      return delegate(session, action.now)
    case 'timeout':
      if (session.deadline === null || action.now < session.deadline) return session
      if (session.phase === 'thinking') {
        return phase({ ...session, timeLeft: 0 }, 'waiting', session.deadline + session.waitingLeft)
      }
      return session.phase === 'waiting'
        ? autoAnswer({ ...session, timeLeft: 0, waitingLeft: 0 }) : session
    case 'advance':
      if (session.phase === 'asking') return promptForReply(session, action.now)
      if (session.phase === 'auto-answer' || session.phase === 'user-answer') return answerCompleted(session)
      return session.phase === 'nodding' ? nextTurn(session) : session
  }
}
