/** @param {import('./index').InterviewChunk} chunk @param {string} id */
export function unpackInterview(chunk, id) {
  const entry = chunk.interviews.find((interview) => interview.id === id)
  if (!entry) return undefined
  return {
    ...entry,
    rounds: entry.rounds.map((round) => ({
      ...round,
      questions: round.questions.map(({ definition, seq, thinkingTime }) => ({
        ...chunk.definitions[definition], seq, thinkingTime,
      })),
    })),
  }
}
