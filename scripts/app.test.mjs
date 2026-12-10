import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { mock, test } from 'node:test'
import ts from 'typescript'
import { unpackInterview } from '../src/data/chunk.mjs'
import { readingCases, readingFollowUps } from '../src/data/reading-cases.mjs'
import { readingCopy } from '../src/data/reading-copy.mjs'
import { readingDepth } from '../src/data/reading-depth.mjs'
import { readingDemos } from '../src/data/reading-demos.mjs'
import { followUpNotes, scaleExamples, scaleQuestion } from '../src/data/reading-followups.mjs'
import { sceneReading } from '../src/data/scene-reading.mjs'
import { scenePractice } from '../src/data/scene-practice.mjs'
import { sceneEngineering } from '../src/data/scene-engineering.mjs'
import { sceneExperiments } from '../src/data/scene-experiments.mjs'
import { candidateReply, interviewerQuestion, nextTurnPauseMs, recordingSample, roundBriefingMs, spokenLineMs, speechRate, viewingTimeSeconds } from '../src/data/dialogue.mjs'
import { availableRecordingId } from './recording-ids.mjs'

const project = new URL('../', import.meta.url)
async function json(name) {
  return JSON.parse(await readFile(new URL(`src/data/generated/${name}.json`, project), 'utf8'))
}

async function interviewsIn(group) {
  const chunk = await json(group)
  return chunk.interviews.map(({ id }) => unpackInterview(chunk, id))
}

async function importTypeScript(name, dependencies = {}) {
  const source = await readFile(new URL(`src/${name}.ts`, project), 'utf8')
  let { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  })
  for (const [path, url] of Object.entries(dependencies)) {
    outputText = outputText.replaceAll(`'${path}'`, JSON.stringify(url))
  }
  const url = `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`
  return { exports: await import(url), url }
}

const [interview] = await interviewsIn('bytedance')
const { exports: { createSession, currentTurn, reduceSession } } = await importTypeScript('session', { './data/dialogue.mjs': new URL('src/data/dialogue.mjs', project).href })
const clockModule = await importTypeScript('playback-clock')
const { PlaybackClock } = clockModule.exports
const storageModule = await importTypeScript('storage')
const { recordCompletions, toggleMastered, progressFor } = storageModule.exports
const { exports: { defaultSettings, localEndpoints, localRequest, playLine, readSettings, requestLocalAudio } } = await importTypeScript('speech', {
  './storage': storageModule.url,
  './playback-clock': clockModule.url,
  './local-tts.mjs': new URL('src/local-tts.mjs', project).href,
  './data/dialogue.mjs': new URL('src/data/dialogue.mjs', project).href,
})

function dispatch(session, type, now = 0) {
  return reduceSession(session, { type, revision: session.revision, now })
}

test('catalog generates 104 distinct scripts with complete question IDs and follow-ups', async () => {
  const catalog = await json('catalog')
  assert.equal(catalog.length, 104)
  assert.equal(new Set(catalog.map((entry) => entry.id)).size, 104)
  const groups = [...new Set(catalog.map((entry) => entry.group))]
  assert.equal(groups.length, 5)
  for (const group of groups) {
    const chunk = await interviewsIn(group)
    const signatures = new Set()
    for (const item of chunk) {
      const questions = item.rounds.flatMap((round) => round.questions)
      assert.equal(item.questionCount, questions.length)
      assert.equal(item.roundCount, item.rounds.length)
      assert.equal(new Set(questions.map((q) => q.id)).size, questions.length)
      assert.equal(questions[0].type, 'project-deep-dive')
      assert.equal(questions.filter((question) => question.type === 'project-deep-dive').length, 3)
      for (const [i, question] of questions.entries()) {
        assert.equal(question.seq, i + 1)
        assert(question.referenceAnswer && question.followUps.every((turn) => turn.question && turn.referenceAnswer))
        if (question.type === 'project-deep-dive') assert(question.followUps.length >= 2)
        if (question.type === 'coding') assert(/(?:放大|翻)\s*(?:10|十)\s*倍/.test(question.followUps.at(-1).question))
      }
      signatures.add(questions.map((q) => q.id).join('|'))
    }
    assert.equal(signatures.size, chunk.length)
  }
})

test('all scenes have distinct scenario titles and a continuous chapter outline', async () => {
  const catalog = await json('catalog')
  assert.equal(new Set(catalog.map(({ title }) => title)).size, catalog.length)
  for (const group of new Set(catalog.map(({ group }) => group))) {
    for (const interview of await interviewsIn(group)) {
      const chapters = interview.rounds.flatMap(({ chapters }) => chapters)
      const ids = chapters.map(({ id }) => id)
      const before = (earlier, later) => {
        assert(ids.includes(earlier) && ids.includes(later) && ids.indexOf(earlier) < ids.indexOf(later),
          `${interview.id}: ${earlier} should come before ${later}`)
      }
      assert(interview.opening)
      assert.equal(ids[0], 'opening')
      assert.equal(ids.at(-1), 'delivery')
      assert.equal(ids.length, new Set(ids).size)
      if (group === 'ai') {
        before('knowledge', 'streaming')
        before('streaming', 'actions')
        before('actions', 'routing')
        before('routing', 'evaluation')
      } else {
        before('runtime', 'database')
        before('database', 'code')
        before('code', 'state')
        before('state', 'incidents')
        before('incidents', 'architecture')
      }
      for (const round of interview.rounds) {
        assert.deepEqual(round.chapters.flatMap(({ questionIds }) => questionIds), round.questions.map(({ id }) => id))
        assert(round.chapters.every(chapter => chapter.questionIds.length > 0 && chapter.title && chapter.intro))
      }
      assert.deepEqual(new Set(interview.topics), new Set(interview.rounds.flatMap(({ questions }) => questions.map(({ topic }) => topic))))
    }
  }
})

test('every reading scene has original evidence, decisions and checks with valid topic references', async () => {
  const catalog = await json('catalog')
  const topics = new Set((await json('reading-topics')).map(({ id }) => id))
  const parts = { evidence: new Set(), decision: new Set(), check: new Set() }
  for (const { id } of catalog) {
    const scene = sceneReading(id)
    assert(scene, `${id} is missing a reading scenario`)
    for (const [field, values] of Object.entries(parts)) {
      assert(scene[field].trim(), `${id} is missing ${field}`)
      assert(!values.has(scene[field]), `${id} has repeated ${field}`)
      values.add(scene[field])
    }
    assert(scene.topicIds.length > 0 && scene.topicIds.every(topic => topics.has(topic)), id)
    assert.equal(scene.topicIds.length, new Set(scene.topicIds).size, id)
  }
})

test('all scene guides include a distinct implementation artifact and counterexample', async () => {
  const catalog = await json('catalog')
  assert.deepEqual(new Set(Object.keys(sceneEngineering)), new Set(catalog.map(({ id }) => id)))
  const artifacts = new Set()
  const counterexamples = new Set()
  for (const [id, [title, artifact, why, counterexample]] of Object.entries(sceneEngineering)) {
    assert(title.trim() && why.trim() && counterexample.trim(), id)
    assert(artifact.trim().split('\n').length >= 2, id)
    assert(!artifacts.has(artifact) && !counterexamples.has(counterexample), id)
    artifacts.add(artifact)
    counterexamples.add(counterexample)
  }
})

test('every reading scene has its own intermediate exercise and senior decision', async () => {
  const catalog = await json('catalog')
  assert.deepEqual(new Set(Object.keys(scenePractice)), new Set(catalog.map(({ id }) => id)))
  for (const field of ['exercise', 'tradeoff', 'discussion']) {
    const entries = Object.values(scenePractice).map(row => row[field].trim())
    assert(entries.every(Boolean), field)
    assert.equal(new Set(entries).size, catalog.length, field)
  }
  for (const [id, { sample, sampleAnswer }] of Object.entries(scenePractice)) {
    assert.equal(Boolean(sample?.trim()), Boolean(sampleAnswer?.trim()), id)
  }
})

test('the scene experiments expose failures for the same input their guarded versions handle', () => {
  const expected = {
    'bytedance-backend-001': [/最终读到 v41/, /最终读到 v42/],
    'bytedance-backend-002': [/剩余库存 -1/, /剩余库存 0/],
    'bytedance-backend-003': [/净额 -3000 分/, /净额 0 分/],
    'tencent-backend-002': [/位点为 110/, /位点为 102/],
    'ai-backend-001': [/选用 v3/, /选用 v4/],
    'ai-backend-002': [/#16、#18/, /#16、#17、#18/],
  }
  assert.deepEqual(Object.keys(sceneExperiments).sort(), Object.keys(expected).sort())
  for (const [id, run] of Object.entries(sceneExperiments)) {
    assert(sceneEngineering[id], id)
    const broken = run(false)
    const repaired = run(true)
    assert.equal(broken.passed, false, id)
    assert.equal(repaired.passed, true, id)
    assert.match(broken.lines.join('\n'), expected[id][0])
    assert.match(repaired.lines.join('\n'), expected[id][1])
  }
})

test('the canonical topic library preserves distinct follow-ups without duplicating question blocks', async () => {
  const catalog = await json('catalog')
  const expected = new Map()
  for (const group of new Set(catalog.map(({ group }) => group))) {
    for (const interview of await interviewsIn(group)) {
      for (const question of interview.rounds.flatMap(round => round.questions)) {
        const turns = expected.get(question.id) ?? new Set()
        for (const { question: prompt, referenceAnswer } of question.followUps) turns.add(JSON.stringify([prompt, referenceAnswer]))
        expected.set(question.id, turns)
      }
    }
  }
  const actual = await json('reading-topics')
  assert.equal(actual.length, expected.size)
  const byId = new Map(actual.map(({ id, followUps }) =>
    [id, followUps.map(({ question, referenceAnswer }) => JSON.stringify([question, referenceAnswer]))]))
  assert.equal(byId.size, actual.length)
  const allAnswers = [...byId.values()].flat()
  assert.equal(new Set(allAnswers).size, allAnswers.length, 'exact follow-ups have one owner across the library')
  for (const { id, sharedTopics } of actual) {
    const directAnswers = byId.get(id)
    const borrowed = sharedTopics.flatMap(owner => {
      assert(owner !== id && byId.has(owner), id)
      const answers = byId.get(owner).filter(answer => expected.get(id).has(answer))
      assert(answers.length > 0, id)
      return answers
    })
    assert.deepEqual(new Set([...directAnswers, ...borrowed]), expected.get(id), id)
  }
})

test('every interview exceeds 40 minutes of spoken content alone at normal speed', async () => {
  const catalog = await json('catalog')
  const recordings = await json('recording-index')
  const durations = JSON.parse(await readFile(new URL('src/data/recording-durations.json', project), 'utf8').catch((error) => {
    if (error.code !== 'ENOENT') throw error
    return '{}'
  }))
  const durationOf = (role, text) => durations[recordings[role][text]]
  const groups = new Set(catalog.map((entry) => entry.group))
  for (const group of groups) {
    for (const interview of await interviewsIn(group)) {
      const questions = interview.rounds.flatMap((round) => round.questions)
      const types = new Set(questions.map((question) => question.type))
      assert.deepEqual([...types].sort(), ['closing', 'coding', 'project-deep-dive', 'system-design', 'technical'])
      assert.equal(questions.at(-1).type, 'closing')
      assert(questions.filter((question) => question.followUps.length >= 4).length >= 14)
      const spokenMs = questions.flatMap((question) => [question, ...question.followUps]).reduce(
        (time, turn) => time + spokenLineMs(interviewerQuestion(turn), speechRate('interviewer', 1))
          + spokenLineMs(candidateReply(turn), speechRate('candidate', 1)), 0,
      )
      assert(spokenMs > 40 * 60_000, `${interview.id}: ${spokenMs} spoken ms`)
      assert.equal(interview.estimatedSeconds, viewingTimeSeconds(interview.rounds, durationOf))
      assert.equal(catalog.find(({ id }) => id === interview.id).estimatedSeconds, interview.estimatedSeconds)
      for (const round of interview.rounds) assert.equal(round.estimatedSeconds, viewingTimeSeconds([round], durationOf))
    }
  }
})

test('every reading document has a complete animation for each technical topic', async () => {
  const groups = new Set((await json('catalog')).map(({ group }) => group))
  const covered = new Set()
  for (const group of groups) {
    for (const interview of await interviewsIn(group)) {
      for (const question of interview.rounds.flatMap(({ questions }) => questions)) {
        const copy = readingCopy[question.id]
        assert(copy?.length >= 3 && copy.every(paragraph => paragraph.trim()), `${interview.id}: ${question.id}`)
        if (question.type === 'closing') continue
        const steps = readingDemos[question.id]
        assert.equal(steps?.length, 3, `${interview.id}: ${question.id}`)
        assert.equal(new Set(steps.map(([label]) => label)).size, steps.length, question.id)
        assert(steps.every((step) => step.length === 3 && step.every((field) => field.trim())), question.id)
        covered.add(question.id)
      }
    }
  }
  assert.deepEqual(Object.keys(readingDemos).sort(), [...covered].sort())
})

test('every reading question and follow-up has its own conclusion or practical verification', async () => {
  const groups = new Set((await json('catalog')).map(({ group }) => group))
  const topics = new Set()
  const followUps = new Set()
  const scaleTopics = new Set()
  for (const group of groups) {
    for (const interview of await interviewsIn(group)) {
      for (const { id, followUps: turns } of interview.rounds.flatMap(({ questions }) => questions)) {
        const depth = readingDepth[id]
        assert(depth?.length >= 2 && depth.every(field => field.trim()), `${interview.id}: ${id}`)
        topics.add(id)
        for (const { question } of turns) {
          const note = followUpNotes[question]
          assert(note?.length === 2 && note.every(field => field.trim()), `${interview.id}: ${question}`)
          assert.notEqual(note[0], question)
          followUps.add(question)
          if (question === scaleQuestion) {
            assert(scaleExamples[id]?.trim(), id)
            scaleTopics.add(id)
          }
        }
      }
    }
  }
  assert.deepEqual(topics, new Set(Object.keys(readingDepth)))
  assert.deepEqual(followUps, new Set(Object.keys(followUpNotes)))
  assert.deepEqual(scaleTopics, new Set(Object.keys(scaleExamples)))
})

test('evidence cases cover the applied chapters and expanded follow-ups link to cases in the same interview', async () => {
  const groups = new Set((await json('catalog')).map(({ group }) => group))
  const coveredCases = new Set()
  const linkedFollowUps = new Set()
  for (const group of groups) {
    for (const interview of await interviewsIn(group)) {
      const questions = interview.rounds.flatMap(({ questions }) => questions)
      const ids = new Set(questions.map(question => question.id))
      for (const { id, followUps } of questions) {
        if (readingCases[id]) coveredCases.add(id)
        const expanded = readingFollowUps[id]
        if (!expanded) continue
        assert(followUps.some(turn => turn.question === expanded.question), `${interview.id} is missing the expanded follow-up`)
        assert(readingCases[expanded.caseId] && ids.has(expanded.caseId), `${interview.id} links to a missing case`)
        assert(expanded.answer.length >= 2 && expanded.answer.every(paragraph => paragraph.trim()))
        linkedFollowUps.add(id)
      }
      for (const { id, questionIds } of interview.rounds.flatMap(({ chapters }) => chapters)) {
        if (id === 'opening' || (group === 'ai' && id === 'runtime')) continue
        assert(questionIds.some(questionId => readingCases[questionId]), `${interview.id}: ${id} is missing a walkthrough`)
      }
    }
  }
  assert.deepEqual(coveredCases, new Set(Object.keys(readingCases)))
  assert.deepEqual(linkedFollowUps, new Set(Object.keys(readingFollowUps)))
  for (const [id, { title, steps, checks }] of Object.entries(readingCases)) {
    assert(title.trim() && steps.length >= 2 && checks.length > 0 && checks.every(check => check.trim()), id)
    assert(steps.every(step => step.question.trim() && step.evidence.trim()
      && step.answer.length > 0 && step.answer.every(paragraph => paragraph.trim())), id)
    assert.equal(new Set(steps.map(step => step.question)).size, steps.length, id)
  }
})

test('watch time accounts for long recordings and keeps the transcript reading minimum', () => {
  const question = { question: '问', referenceAnswer: '答。', followUps: [] }
  const rounds = [{ questions: [question] }]
  const playback = (role) => role === 'interviewer' ? 15_000 : 20
  const expected = Math.ceil((roundBriefingMs + 15_000 / speechRate('interviewer', 1)
    + spokenLineMs(question.referenceAnswer, speechRate('candidate', 1)) + nextTurnPauseMs(false)) / 1000)
  assert.equal(viewingTimeSeconds(rounds, playback), expected)
})

test('the recording plan covers the exact dialogue used at runtime and indexes only available clips', async () => {
  const plan = await json('recording-plan')
  const index = await json('recording-index')
  const lookup = new Map(plan.map((line) => [JSON.stringify([line.role, line.text]), line]))
  assert.equal(lookup.size, plan.length)
  assert.equal(new Set(plan.flatMap(({ id, edgeId }) => [id, edgeId])).size, 2 * plan.length)
  const expected = new Set([JSON.stringify(['interviewer', recordingSample])])
  const groups = new Set((await json('catalog')).map((entry) => entry.group))
  for (const group of groups) {
    for (const scene of await interviewsIn(group)) {
      for (const round of scene.rounds) {
        for (const question of round.questions) {
          for (const turn of [question, ...question.followUps]) {
            assert(turn.interviewerPrompt?.trim() && turn.candidateAutoReply?.trim(), turn.question)
            assert.notEqual(interviewerQuestion(turn), turn.question)
            assert.notEqual(candidateReply(turn), turn.referenceAnswer)
            expected.add(JSON.stringify(['interviewer', interviewerQuestion(turn)]))
            expected.add(JSON.stringify(['candidate', candidateReply(turn)]))
          }
        }
      }
    }
  }
  assert.deepEqual(new Set(lookup.keys()), expected)
  const files = new Set(await readdir(new URL('public/audio/', project)).catch((error) => {
    if (error.code !== 'ENOENT') throw error
    return []
  }))
  const expectedIndex = { interviewer: {}, candidate: {} }
  for (const line of plan) {
    const id = availableRecordingId(line, files)
    if (!id) continue
    expectedIndex[line.role][line.text] = id
    const file = await readFile(new URL(`public/audio/${id}.mp3`, project))
    assert(file.length > 0)
  }
  assert.deepEqual(index, expectedIndex)
})

test('pausing freezes the playback clock and preserves pending timer delays', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const clock = new PlaybackClock(Date.now)
  const start = clock.now()
  const done = mock.fn()
  clock.after(5000, done)
  t.mock.timers.tick(1100)
  clock.pause()
  const whilePaused = mock.fn()
  clock.after(600, whilePaused)
  t.mock.timers.tick(30_000)
  assert.equal(clock.now(), start + 1100)
  assert.equal(done.mock.callCount(), 0)
  assert.equal(whilePaused.mock.callCount(), 0)
  clock.resume()
  t.mock.timers.tick(3900)
  assert.equal(done.mock.callCount(), 1)
  assert.equal(whilePaused.mock.callCount(), 1)
})

test('paused sessions hold the current turn, deadline and revision', () => {
  const asking = dispatch(createSession(interview, 'user', 0), 'continue')
  const thinking = dispatch(asking, 'advance', 1000)
  const paused = reduceSession(thinking, { type: 'pause' })
  assert.equal(paused.revision, thinking.revision)
  assert.equal(paused.deadline, thinking.deadline)
  assert.equal(dispatch(paused, 'timeout', thinking.deadline + 5000), paused)
  assert.equal(dispatch(paused, 'delegate'), paused)
  assert.equal(reduceSession(paused, { type: 'submit', revision: paused.revision, text: '回答' }), paused)
  assert.equal(reduceSession(paused, { type: 'ownership', ownership: 'auto', now: 1000 }), paused)
  const resumed = reduceSession(paused, { type: 'resume' })
  assert.deepEqual(resumed, thinking)
  assert.equal(dispatch(resumed, 'timeout', thinking.deadline).phase, 'waiting')
})

test('a recording fetched during pause starts on resume and keeps its media position', async (t) => {
  let respond
  t.mock.method(globalThis, 'fetch', () => new Promise((resolve) => { respond = resolve }))
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'Audio')
  let audio
  class FakeAudio {
    currentTime = 0
    duration = 10
    constructor() { audio = this }
    play = mock.fn(async () => { this.onplaying?.() })
    pause = mock.fn()
    load() {}
    removeAttribute() {}
  }
  Object.defineProperty(globalThis, 'Audio', { configurable: true, value: FakeAudio })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'Audio', descriptor)
    else Reflect.deleteProperty(globalThis, 'Audio')
  })
  const clock = new PlaybackClock()
  const callbacks = { start: mock.fn(), end: mock.fn(), failure: mock.fn() }
  const stop = playLine('文本', 'interviewer', defaultSettings, callbacks, { clock, recording: '/audio/clip.mp3' })
  try {
    clock.pause()
    respond(new Response('audio', { headers: { 'Content-Type': 'audio/mpeg' } }))
    await new Promise(setImmediate)
    assert.equal(audio.play.mock.callCount(), 0)
    clock.resume()
    assert.equal(audio.play.mock.callCount(), 1)
    audio.currentTime = 2.5
    clock.pause()
    assert.equal(audio.pause.mock.callCount(), 2)
    clock.resume()
    assert.equal(audio.currentTime, 2.5)
    assert.equal(audio.play.mock.callCount(), 2)
    assert.equal(callbacks.start.mock.callCount(), 1)
    audio.onended()
    assert.equal(callbacks.end.mock.callCount(), 1)
  } finally {
    stop()
  }
})

test('switching ownership preserves the answer window and rejects old audio callbacks', () => {
  let state = dispatch(createSession(interview, 'user', 0), 'continue')
  const prompt = state.line
  state = dispatch(state, 'advance', 1000)
  const deadline = state.deadline
  state = reduceSession(state, { type: 'ownership', ownership: 'auto', now: 2000 })
  assert.equal(state.phase, 'auto-answer')
  const canceled = state.revision
  state = reduceSession(state, { type: 'ownership', ownership: 'user', now: 9000 })
  assert.equal(state.phase, 'thinking')
  assert.equal(state.deadline, deadline + 7000)
  assert.equal(state.line, prompt)
  assert.equal(state.lines.length, 1)
  assert.equal(reduceSession(state, { type: 'advance', revision: canceled, now: 9100 }), state)
})

test('viewing the system answer delegates only the current response', () => {
  let state = dispatch(createSession(interview, 'user', 0), 'continue')
  state = dispatch(state, 'advance', 1000)
  state = dispatch(state, 'delegate', 8000)
  assert.equal(state.phase, 'auto-answer')
  assert.equal(state.ownership, 'user')
  const reclaimed = reduceSession(state, { type: 'ownership', ownership: 'user', now: 9000 })
  assert.equal(reclaimed.phase, 'thinking')
  assert.equal(reclaimed.deadline, 9000 + state.timeLeft)
  state = dispatch(dispatch(state, 'advance'), 'advance')
  assert.equal(dispatch(state, 'advance').phase, 'thinking')
})

test('deadline transitions to a fixed grace period and keeps the next turn in participation mode', () => {
  let state = dispatch(createSession(interview, 'user', 0), 'continue')
  state = dispatch(state, 'advance', 1000)
  const deadline = state.deadline
  state = dispatch(state, 'timeout', deadline + 3000)
  assert.equal(state.phase, 'waiting')
  assert.equal(state.deadline, deadline + 30_000)
  state = dispatch(state, 'timeout', deadline + 30_000)
  assert.equal(state.phase, 'auto-answer')
  assert.equal(state.ownership, 'user')
  state = dispatch(state, 'advance')
  state = dispatch(state, 'advance')
  assert.equal(state.phase, 'asking')
  assert.equal(state.step, 1)
  assert.equal(state.line.text, interviewerQuestion(currentTurn(state)))
  assert.equal(dispatch(state, 'advance').phase, 'thinking')
})

test('a mixed question earns credit independently without becoming fully observed', () => {
  let state = dispatch(createSession(interview, 'user', 0), 'continue')
  state = dispatch(state, 'advance')
  assert.equal(reduceSession(state, { type: 'submit', revision: state.revision, text: '  ' }), state)
  state = reduceSession(state, { type: 'submit', revision: state.revision, text: ' My solution  ' })
  assert.equal(state.line.text, 'My solution')
  state = dispatch(state, 'advance')
  state = reduceSession(state, { type: 'ownership', ownership: 'auto', now: 0 })
  while (state.index === 0) state = dispatch(state, 'advance')
  const progress = recordCompletions({ interactiveProgress: {}, observerProgress: {} }, interview.id, state.completed)
  const [question] = progressFor(progress, 'user', interview.id).done
  assert.deepEqual(progressFor(progress, 'auto', interview.id).done, [question])
  assert.deepEqual(progressFor(progress, 'auto', interview.id).fullyObserved, [])
  const marked = toggleMastered(progress, 'user', interview.id, question)
  assert.deepEqual(progressFor(marked, 'user', interview.id).mastered, [question])
  assert.deepEqual(progressFor(marked, 'auto', interview.id).mastered, [])
})

test('observer plays through every introduction and every follow-up to completion', () => {
  let state = createSession(interview, 'auto', 0)
  const exchanges = state.items.reduce((total, { question }) => total + 1 + question.followUps.length, 0)
  for (let i = 0; i < exchanges * 3 + interview.roundCount && state.phase !== 'finished'; i++) {
    state = dispatch(state, state.phase === 'intro' ? 'continue' : 'advance')
  }
  assert.equal(state.phase, 'finished')
  assert.equal(state.completed.length, interview.questionCount)
  assert(state.completed.every((item) => item.credit.fullyObserved && !item.credit.user))
})

test('local TTS contract supports JSON POST and query GET', () => {
  const post = localRequest({ ...defaultSettings, endpoint: localEndpoints.audio, localProtocol: 'audio', extra: '{"voice":"test","text":"overridden"}' }, '你好')
  assert.equal(post.url.pathname, '/tts')
  assert.equal(post.options.targetAddressSpace, 'local')
  assert.deepEqual(JSON.parse(post.options.body), { text: '你好', voice: 'test' })
  const get = localRequest({ ...defaultSettings, method: 'GET', endpoint: 'http://127.0.0.1:50001/speak?voice=A', textField: 'input' }, '你好')
  assert.equal(get.options.targetAddressSpace, 'loopback')
  assert.equal(get.url.searchParams.get('voice'), 'A')
  assert.equal(get.url.searchParams.get('input'), '你好')
  assert.throws(() => localRequest({ ...defaultSettings, extra: '[]' }, '你好'))
})

test('Gradio completes the synthesis event and derives a same-mount WAV URL', async (t) => {
  const path = 'D:\\temp\\audio.wav'
  const entry = { path, url: 'http://192.168.1.68:50001/gradio_a/gradio_api/file=unreachable.wav' }
  const wav = new Response('WAVE', { headers: { 'Content-Type': 'audio/wav' } })
  const responses = [
    Response.json({ event_id: 'queued-id' }),
    new Response(`event: heartbeat\r\ndata: null\r\n\r\nevent: complete\r\ndata: ${JSON.stringify([entry])}\r\n\r\n`),
    wav,
  ]
  const fetch = t.mock.method(globalThis, 'fetch', async () => responses.shift())
  const signal = new AbortController().signal
  assert.equal(await requestLocalAudio(defaultSettings, '你好', 'candidate', signal), wav)
  const [submit, events, audio] = fetch.mock.calls.map((call) => call.arguments)
  assert.equal(submit[0].href, localEndpoints.gradio)
  assert.deepEqual(JSON.parse(submit[1].body).data, ['你好', '预训练音色', '中文女', '', null, null, '', 0, false, 1])
  assert.equal(events[0].href, localEndpoints.gradio + '/queued-id')
  assert.equal(audio[0].pathname, '/gradio_api/file=' + encodeURIComponent(path))
  assert([submit, events, audio].every(([, options]) => options.signal === signal && options.targetAddressSpace === 'local'))
})

test('multipart Gradio speech retains all WAV data and ignores the repeated final segment', async (t) => {
  function wave(samples) {
    const bytes = Buffer.alloc(44 + samples.length * 2)
    bytes.write('RIFF')
    bytes.writeUInt32LE(bytes.length - 8, 4)
    bytes.write('WAVEfmt ', 8)
    bytes.writeUInt32LE(16, 16)
    bytes.writeUInt16LE(1, 20)
    bytes.writeUInt16LE(1, 22)
    bytes.writeUInt32LE(22_050, 24)
    bytes.writeUInt32LE(44_100, 28)
    bytes.writeUInt16LE(2, 32)
    bytes.writeUInt16LE(16, 34)
    bytes.write('data', 36)
    bytes.writeUInt32LE(samples.length * 2, 40)
    samples.forEach((sample, index) => bytes.writeInt16LE(sample, 44 + index * 2))
    return bytes
  }
  const event = (kind, file) => `event: ${kind}\ndata: ${JSON.stringify([{ path: file }])}\n\n`
  const events = event('generating', 'first.wav') + 'event: heartbeat\ndata: null\n\n'
    + event('generating', 'last.wav') + event('complete', 'last.wav')
  const responses = [
    Response.json({ event_id: 'test' }),
    new Response(events),
    new Response(wave([100, 200])),
    new Response(wave([-300, -400])),
  ]
  const fetch = t.mock.method(globalThis, 'fetch', async () => responses.shift())
  const response = await requestLocalAudio(defaultSettings, '长段落', 'candidate', new AbortController().signal)
  assert.equal(response.headers.get('content-type'), 'audio/wav')
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), wave([100, 200, -300, -400]))
  assert.equal(fetch.mock.callCount(), 4)
})

test('legacy local settings migrate the former preset and preserve custom direct-audio settings', (t) => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let saved = { source: 'local', endpoint: localEndpoints.audio, speed: 1.25 }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => JSON.stringify(saved) },
  })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  assert.equal(readSettings().endpoint, localEndpoints.gradio)
  assert.equal(readSettings().speed, 1.25)
  saved = { ...saved, endpoint: 'http://127.0.0.1:9876/custom' }
  assert.equal(readSettings().endpoint, saved.endpoint)
  assert.equal(readSettings().localProtocol, 'audio')
})

test('native speech survives missing onend and cancellation cannot advance a stale turn', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const descriptors = new Map(['window', 'speechSynthesis', 'SpeechSynthesisUtterance'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]))
  t.after(() => {
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else Reflect.deleteProperty(globalThis, key)
    }
  })
  const synth = Object.assign(new EventTarget(), {
    speaking: true, paused: false,
    getVoices: () => [{ localService: true, lang: 'zh-CN', voiceURI: 'zh' }],
    speak: mock.fn((utterance) => utterance.onstart()),
    pause: mock.fn(),
    resume: mock.fn(),
    cancel: mock.fn(),
  })
  const Utterance = class {}
  Object.assign(globalThis, { window: globalThis, speechSynthesis: synth, SpeechSynthesisUtterance: Utterance })
  const callbacks = { start: mock.fn(), end: mock.fn(), failure: mock.fn() }
  const text = '一'.repeat(100)
  const clock = new PlaybackClock(Date.now)
  playLine(text, 'interviewer', { ...defaultSettings, source: 'browser' }, callbacks, { clock })
  t.mock.timers.tick(12_100)
  assert.equal(synth.pause.mock.callCount(), 1)
  assert.equal(synth.resume.mock.callCount(), 1)
  clock.pause()
  t.mock.timers.tick(30_000)
  assert.equal(callbacks.end.mock.callCount(), 0)
  assert.equal(synth.pause.mock.callCount(), 2)
  assert.equal(synth.resume.mock.callCount(), 1)
  clock.resume()
  assert.equal(synth.resume.mock.callCount(), 2)
  assert.equal(synth.speak.mock.callCount(), 1)
  t.mock.timers.tick(12_100)
  assert.equal(callbacks.end.mock.callCount(), 1)
  assert.equal(synth.cancel.mock.callCount(), 1)
  const cancel = playLine(text, 'interviewer', { ...defaultSettings, source: 'browser' }, callbacks, { clock })
  const staleEnd = synth.speak.mock.calls.at(-1).arguments[0].onend
  cancel()
  staleEnd()
  t.mock.timers.tick(25_000)
  assert.equal(callbacks.end.mock.callCount(), 1)
})
