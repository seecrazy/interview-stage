/** @param {{ candidateAutoReply?: string, referenceAnswer: string }} turn */
export function candidateReply(turn) {
  return turn.candidateAutoReply ?? turn.referenceAnswer.match(/^[^。！？\n]+[。！？]?/)?.[0] ?? turn.referenceAnswer
}

export const recordingSample = '你好，欢迎来到面试现场。'
