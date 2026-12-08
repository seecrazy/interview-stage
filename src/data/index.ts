import { unpackInterview } from './chunk.mjs'
import metadata from './generated/catalog.json'
import recordingIndex from './generated/recording-index.json'

export type Group = 'bytedance' | 'alibaba' | 'tencent' | 'other' | 'ai'
export type QuestionType = 'project-deep-dive' | 'technical' | 'coding' | 'system-design' | 'closing'
export type Ownership = 'user' | 'auto'
export type Role = 'interviewer' | 'candidate'

export type FollowUp = {
  question: string
  referenceAnswer: string
  interviewerPrompt?: string
  candidateAutoReply?: string
}

export type Question = FollowUp & {
  id: string
  seq: number
  type: QuestionType
  topic: string
  projectBackground?: string
  thinkingTime: number
  followUps: FollowUp[]
}

export type Chapter = {
  id: string
  title: string
  intro: string
  questionIds: string[]
}

export type Round = {
  roundType: string
  label: string
  intro: string
  thinkingTime: number
  estimatedSeconds: number
  chapters: Chapter[]
  questions: Question[]
}

export type InterviewCard = {
  id: string
  company: string
  short: string
  role: string
  track: string
  group: Group
  difficulty: 'normal' | 'hard' | 'expert'
  title: string
  opening: string
  topics: string[]
  color: string
  number: number
  estimatedSeconds: number
  questionCount: number
  roundCount: number
}

export type Interview = InterviewCard & { rounds: Round[] }

type QuestionRef = Pick<Question, 'seq' | 'thinkingTime'> & { definition: number }
type PackedRound = Omit<Round, 'questions'> & { questions: QuestionRef[] }
export type InterviewChunk = {
  definitions: Omit<Question, 'seq' | 'thinkingTime'>[]
  interviews: (InterviewCard & { rounds: PackedRound[] })[]
}

const recordings: Record<Role, Record<string, string>> = recordingIndex

export function recordingUrl(role: Role, text: string) {
  const id = recordings[role][text]
  return id ? `${import.meta.env.BASE_URL}audio/${id}.mp3` : undefined
}

export const formatWatchingTime = (seconds: number) => `约 ${Math.ceil(seconds / 60)} 分钟`

export const catalog = metadata as InterviewCard[]
export const tracks = [
  { id: 'all', label: '全部场次' },
  { id: 'java-backend', label: 'Java 后端' },
  { id: 'ai-backend', label: 'AI 应用后端' },
]
export const difficultyLabels = { normal: '标准', hard: '进阶', expert: '高压' }
export const questionLabels: Record<QuestionType, string> = {
  'project-deep-dive': '项目深挖', technical: '技术基础', coding: '手撕代码', 'system-design': '系统设计', closing: '候选人反问',
}

const chunks = {
  bytedance: () => import('./generated/bytedance.json'),
  alibaba: () => import('./generated/alibaba.json'),
  tencent: () => import('./generated/tencent.json'),
  other: () => import('./generated/other.json'),
  ai: () => import('./generated/ai.json'),
}

export async function loadInterview(card: InterviewCard) {
  const { default: chunk } = await chunks[card.group]()
  return unpackInterview(chunk as InterviewChunk, card.id)
}
