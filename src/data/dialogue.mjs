/** @param {{ question: string, interviewerPrompt?: string }} turn */
export function interviewerQuestion(turn) {
  return turn.interviewerPrompt ?? turn.question
}

/** @param {{ candidateAutoReply?: string, referenceAnswer: string }} turn */
export function candidateReply(turn) {
  return turn.candidateAutoReply ?? turn.referenceAnswer.match(/^[^。！？\n]+[。！？]?/)?.[0] ?? turn.referenceAnswer
}

/** @param {string} answer */
export function answerParagraphs(answer) {
  const sentences = answer.split(/(?<=[。！？])(?=[\p{Script=Han}A-Z0-9])/u)
  const paragraphs = []
  for (const sentence of sentences) {
    const previous = paragraphs.at(-1)
    if (previous && previous.length < 85) paragraphs[paragraphs.length - 1] += sentence
    else paragraphs.push(sentence)
  }
  return paragraphs
}

export const recordingSample = '你好，欢迎来到面试现场。'

// Shared by the catalog estimate and normal-speed playback. Include Latin terms
// and punctuation without treating every byte of an acronym as a Chinese word.
export const roundBriefingMs = 6000

/** @param {boolean} followUp */
export function nextTurnPauseMs(followUp) {
  return followUp ? 1050 : 1650
}

/** @param {'interviewer' | 'candidate'} role @param {number} speed */
export function speechRate(role, speed) {
  return Math.min(2, Math.max(0.5, (role === 'interviewer' ? 1.13 : 0.95) * speed))
}

/** @param {string} text @param {number} rate */
export function spokenLineMs(text, rate) {
  const tokens = text.match(/[A-Za-z]+|[0-9]+|[^\s]/gu) ?? []
  let units = 0
  for (const token of tokens) {
    if (/^[A-Z]{2,}$/.test(token)) units += token.length
    else if (/^[A-Za-z]+$/.test(token)) units += Math.max(1, Math.ceil(token.length / 3))
    else if (/^[0-9]+$/.test(token)) units += token.length
    else if (/[。？！?!]/.test(token)) units += 1.5
    else if (/[，、：；,.]/.test(token)) units += 0.55
    else units += 1
  }
  return Math.max(650, Math.round(units / (6.5 * rate) * 1000))
}

/**
 * @typedef {{ question: string, referenceAnswer: string, interviewerPrompt?: string, candidateAutoReply?: string }} Exchange
 */
/**
 * @param {{ questions: Array<Exchange & { followUps: Exchange[] }> }[]} rounds
 * @param {(role: 'interviewer' | 'candidate', text: string) => number | undefined} [recordingDuration]
 */
export function viewingTimeSeconds(rounds, recordingDuration) {
  const lineMs = (/** @type {'interviewer' | 'candidate'} */ role, /** @type {string} */ text) => {
    const rate = speechRate(role, 1)
    return Math.max(spokenLineMs(text, rate), (recordingDuration?.(role, text) ?? 0) / rate)
  }
  let time = 0
  for (const round of rounds) {
    time += roundBriefingMs
    for (const question of round.questions) {
      const exchanges = [question, ...question.followUps]
      for (const [index, exchange] of exchanges.entries()) {
        time += lineMs('interviewer', interviewerQuestion(exchange))
        time += lineMs('candidate', candidateReply(exchange))
        time += nextTurnPauseMs(index < exchanges.length - 1)
      }
    }
  }
  return Math.ceil(time / 1000)
}
