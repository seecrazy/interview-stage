import type { Ownership } from './data'
import type { Completion } from './session'

export type ModeProgress = {
  done: string[]
  mastered: string[]
  fullyObserved: string[]
}
export type Progress = {
  interactiveProgress: Record<string, ModeProgress>
  observerProgress: Record<string, ModeProgress>
}

const progressKey = 'interview-stage.progress.v1'
export const modeKey = { user: 'interactiveProgress', auto: 'observerProgress' } as const
export const blankProgress: ModeProgress = { done: [], mastered: [], fullyObserved: [] }

export function readLocal<T>(key: string, fallback: T): T {
  try {
    const entry = localStorage.getItem(key)
    return entry ? JSON.parse(entry) ?? fallback : fallback
  } catch {
    return fallback
  }
}

export function writeLocal<T>(key: string, data: T) {
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch {
    // The current tab remains usable when storage is unavailable.
  }
}

export function readProgress(fallback: Progress = { interactiveProgress: {}, observerProgress: {} }): Progress {
  return readLocal(progressKey, fallback)
}

export function writeProgress(progress: Progress) {
  writeLocal(progressKey, progress)
}

export function progressFor(progress: Progress, mode: Ownership, id: string): ModeProgress {
  return progress[modeKey[mode]]?.[id] ?? blankProgress
}

function unique(items: string[], id: string) {
  return items.includes(id) ? items : [...items, id]
}

export function recordCompletions(progress: Progress, id: string, completions: Completion[]): Progress {
  let user = progressFor(progress, 'user', id)
  let auto = progressFor(progress, 'auto', id)
  for (const { questionId, credit } of completions) {
    if (credit.user) user = { ...user, done: unique(user.done, questionId) }
    if (credit.auto) auto = { ...auto, done: unique(auto.done, questionId) }
    if (credit.fullyObserved) auto = { ...auto, fullyObserved: unique(auto.fullyObserved, questionId) }
  }
  return {
    interactiveProgress: { ...progress.interactiveProgress, [id]: user },
    observerProgress: { ...progress.observerProgress, [id]: auto },
  }
}

export function toggleMastered(progress: Progress, mode: Ownership, id: string, questionId: string): Progress {
  const key = modeKey[mode]
  const entry = progressFor(progress, mode, id)
  const mastered = entry.mastered.includes(questionId)
    ? entry.mastered.filter((item) => item !== questionId) : [...entry.mastered, questionId]
  return { ...progress, [key]: { ...progress[key], [id]: { ...entry, mastered } } }
}
