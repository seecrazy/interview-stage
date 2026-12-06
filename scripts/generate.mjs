import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { candidateReply, recordingSample, viewingTimeSeconds } from '../src/data/dialogue.mjs'
import { aiCases, closingCase, companyCases, experimentCase, javaCases, ownershipCase, sharedCases } from './case-work.mjs'
import { aiCore, aiProjects, javaCore, javaProjects } from './questions.mjs'

const audioFolder = new URL('../public/audio/', import.meta.url)
const sourceDurations = new URL('../src/data/recording-durations.json', import.meta.url)
const files = new Set(await readdir(audioFolder).catch((error) => {
  if (error.code !== 'ENOENT') throw error
  return []
}))
const durations = JSON.parse(await readFile(sourceDurations, 'utf8').catch((error) => {
  if (error.code !== 'ENOENT') throw error
  return '{}'
}))
const recordingIds = new Map()

function recordingId(role, text) {
  const key = JSON.stringify([role, text])
  if (!recordingIds.has(key)) {
    recordingIds.set(key, createHash('sha256').update(JSON.stringify(['gradio-v2', role, text])).digest('hex').slice(0, 24))
  }
  return recordingIds.get(key)
}

function recordingDuration(role, text) {
  const id = recordingId(role, text)
  return files.has(id + '.mp3') ? durations[id] : undefined
}

const groups = [
  { id: 'bytedance', name: '字节跳动', short: '字', count: 20, style: '事故追溯', colors: 'cyan' },
  { id: 'alibaba', name: '阿里巴巴', short: '阿', count: 20, style: '一致性与系统边界', colors: 'orange' },
  { id: 'tencent', name: '腾讯', short: '腾', count: 16, style: '场景排查与算法', colors: 'blue' },
  { id: 'other', name: '其他大厂', short: '厂', count: 16, style: '稳定性与容量', colors: 'pink' },
  { id: 'ai', name: 'AI 应用后端', short: 'AI', count: 32, style: '证据、评测与成本', colors: 'violet' },
]
const otherCompanies = [['美团', '美'], ['京东', '京'], ['快手', '快'], ['百度', '百']]

const redisChains = {
  bytedance: [
    ['失效事件在异步投递前丢失，如何确定哪批订单受影响？', '用提交的数据库版本和 outbox 水位确定缺口，对照缓存版本定位受影响的订单。'],
    ['对账发现十万条差异，怎么修复才不会打满主库？', '按版本和分片批量幂等失效，限速重建，监控主库与再次对账的误差。'],
  ],
  alibaba: [
    ['如果采用延迟双删，第二次删除的窗口如何确定？', '用从库滞后、读耗时和回填分布估算窗口，同时明确它无法提供严格一致性。'],
    ['二次删除失败时，怎么用 binlog 订阅兜底？', '订阅提交后的变更，持久化位点并以版本幂等处理失效。监控积压，失败走重试和重放。'],
  ],
  tencent: [
    ['如果线上用户反馈已支付订单显示未支付，你先取哪三份证据？', '按订单核对主库状态、缓存版本与变更时间线，再查读取实例和调用链。'],
    ['复现只发生在单分片，如何止损和验证根因？', '定向绕开该分片的缓存读，采样比较版本，确认恢复后灰度恢复流量。'],
  ],
}

const lenses = {
  bytedance: [
    ['这条链路在哪个阶段第一次暴露异常？你会用什么证据回溯？', '对齐请求、版本和时间线，找到首个失败或积压点，再验证故障能否稳定复现。'],
    ['事故流量恢复了，哪些业务数据仍需要对账，怎么分批修复？', '以权威记录和故障窗口圈定影响集合，分批幂等修复并验证差异收敛。'],
  ],
  alibaba: [
    ['把方案的事务边界讲清楚。边界外的失败怎么处理？', '先明确权威状态和原子性范围，再为边界外的副作用记录标识、重试和补偿。'],
    ['两个写入版本乱序到达，怎样确保下游状态只向前推进？', '给实体维护单调版本，原子拒绝旧版本，缺口通过重放或读取权威状态补齐。'],
  ],
  tencent: [
    ['线上只有少量请求受影响，如何用对照组缩小排查范围？', '按路由、分片和版本拆分指标，用同一请求特征构造对照并核对调用链。'],
    ['你如何验证止损操作确实生效，再逐步恢复流量？', '先明确受影响业务的错误率与尾延迟，观测分批对照结果，设回滚阈值再恢复。'],
  ],
  other: [
    ['如果一个依赖容量下降一半，你先保护哪条业务路径？', '按业务优先级定义资源预留和降级，观察等待时间与拒绝反馈，限制回源压力。'],
    ['恢复后怎样防止请求重放把依赖再压垮一次？', '把积压分级分片，有上限地重放，按资源水位动态调速并保留可中断的恢复点。'],
  ],
  ai: [
    ['准备上线时，哪一类失败样本会让你停止灰度？', '结合场景风险明确回滚门禁，特别覆盖关键路径、权限边界及关键证据缺失。'],
    ['质量、首字时间与单次成本只能优先守住两个，你如何做决定？', '先确保场景的最低质量门槛，再依据业务对交互延迟或预算的约束选择路线并保留观测。'],
  ],
}

const complexityAnswers = {
  lru: '哈希表定位与链表调整单次平均 O(1)，空间 O(C)。容量增大首先验证内存和驱逐行为，并发增大先看共享链表的锁竞争。',
  'top-k': '精确计数为 O(N + U log K) 时间、O(U + K) 空间。唯一用户数随数据增加时优先看计数内存，再看分区倾斜。',
  window: '单次操作均摊 O(1)，单租户保留至多 100 条成功请求的时间戳。租户数增加先看状态内存，请求集中时先看单分片争用。',
}

function pick(items, index) {
  return items[index % items.length]
}

function makeQuestion(source, group, seq, thinkingTime) {
  const extraThinking = { coding: 90, 'system-design': 65, 'project-deep-dive': 25 }[source.type] ?? 0
  const answerTime = thinkingTime + extraThinking
  if (source.followUps) {
    return {
      id: source.id, seq, type: source.type, topic: source.topic, question: source.question,
      thinkingTime: answerTime, referenceAnswer: source.referenceAnswer, candidateAutoReply: source.candidateAutoReply,
      followUps: source.followUps,
    }
  }
  const first = [source.followUp, source.followUpAnswer]
  const policy = lenses[group.id]
  const companyChain = source.id === 'orders' && redisChains[group.id]
  const followUps = companyChain || [first]
  const extra = companyChain ? [] : source.type === 'project-deep-dive'
    ? policy
    : source.type === 'coding'
      ? [['时间复杂度？数据量放大 10 倍哪里先撑不住？', complexityAnswers[source.id]]]
      : source.type === 'system-design' ? [policy[1]] : []
  return {
    id: source.id,
    seq,
    type: source.type,
    topic: source.topic,
    question: source.prompt,
    ...(source.type === 'project-deep-dive' ? { projectBackground: source.prompt.split('。')[0] + '。' } : {}),
    thinkingTime: answerTime,
    referenceAnswer: source.summary + source.detail,
    candidateAutoReply: source.summary + source.detail,
    followUps: [...followUps, ...extra].map(([question, referenceAnswer]) => ({
      question, referenceAnswer, candidateAutoReply: referenceAnswer,
    })),
  }
}

function selectQuestions(group, index) {
  if (group.id === 'ai') {
    const basics = [...javaCore.slice(0, 7), ...aiCore.filter((q) => q.type === 'technical')]
    const designs = aiCore.filter((q) => q.type === 'system-design')
    const engineering = aiCore.filter((q) => q.type === 'technical')
    const first = pick(aiProjects, index)
    const second = pick(aiProjects, index + 1 + (Math.floor(index / aiProjects.length) % (aiProjects.length - 1)))
    let later = pick(engineering, index * 3 + 2)
    const foundation = pick(basics, index)
    if (later.id === foundation.id) later = pick(engineering, index * 3 + 3)
    return [
      ['basics', '一面：项目与 AI 工程', 50, [first, second, foundation]],
      ['design', '二面：系统设计与上线', 70, [pick(designs, index), later, pick(designs, index + 1)]],
    ]
  }

  const starts = { bytedance: 0, alibaba: 2, tencent: 4, other: 6 }
  const offset = starts[group.id]
  const first = pick(javaProjects, index + offset)
  const second = pick(javaProjects, index + offset + 1 + Math.floor(index / javaProjects.length))
  const fundamentals = javaCore.slice(0, 7)
  const scenarios = javaCore.slice(7, 12)
  const algorithms = javaCore.filter((q) => q.type === 'coding')
  const designs = javaCore.filter((q) => q.type === 'system-design')
  const base = pick(fundamentals, index + offset)
  const algo = pick(algorithms, index)
  const scenario = pick(scenarios, index * 2 + offset)
  const architecture = pick(designs, index * 2 + offset)
  if (group.id === 'tencent') {
    return [
      ['basics', '一面：项目、算法与基础', 50, [first, second, algo, base]],
      ['scenarios', '二面：线上场景', 60, [scenario, architecture]],
    ]
  }
  if (group.id === 'alibaba') {
    return [
      ['basics', '一面：项目与基础', 55, [first, second, base]],
      ['design', '二面：系统设计', 70, [architecture, algo]],
      ['manager', '三面：业务判断与稳定性', 50, [scenario, pick(scenarios, index * 2 + offset + 1)]],
    ]
  }
  return [
    ['basics', '一面：基础与项目', 50, [first, second, base]],
    ['scenarios', '二面：业务场景', 45, [scenario, algo]],
    ['design', '三面：系统设计', 65, [architecture, pick(designs, index * 2 + offset + 1)]],
  ]
}

const roundFocus = {
  basics: '从一段项目经历开始，明确个人职责、规模和结果，再核对基础与现场推演。',
  scenarios: '根据新出现的指标和用户反馈缩小范围，给出验证、止损与恢复步骤。',
  design: '先对齐约束，再讨论方案、代价、故障边界与上线验收。',
  manager: '结合业务目标，说明优先级、协作和交接，最后留出反问时间。',
}

function rotated(items, index) {
  const start = index % items.length
  return [...items.slice(start), ...items.slice(0, start)]
}

function expandRounds(group, index, rounds) {
  const isAI = group.id === 'ai'
  const bank = isAI ? aiCases : javaCases
  const core = isAI ? [...aiCore, ...javaCore.slice(0, 7)] : javaCore
  const reservedIds = new Set(rounds.flatMap(([, , , questions]) => questions.map(({ id }) => id)))
  const byKind = [
    rotated(core.filter((question) => question.type === 'technical' && !reservedIds.has(question.id)), index),
    rotated(core.filter((question) => question.type === 'system-design' && !reservedIds.has(question.id)), index),
  ]
  for (const source of [...byKind[0].slice(0, 5), ...byKind[1].slice(0, 2)]) {
    const target = source.type === 'system-design' ? rounds.find((round) => round[0] === 'design') ?? rounds.at(-1)
      : source.id.startsWith('cache') || ['jmm', 'gc', 'chm', 'spring', 'index', 'mvcc', 'pool'].includes(source.id)
        ? rounds[0] : rounds[1]
    target[3].push(source)
  }
  const cases = [...rotated(bank, index), ...rotated(sharedCases, index), experimentCase, companyCases[group.id]]
  const designRound = rounds.find((round) => round[0] === 'design') ?? rounds.at(-1)
  const opsRound = rounds.find((round) => round[0] === 'scenarios') ?? rounds[1]
  const managementRound = rounds.find((round) => round[0] === 'manager')
  for (const item of cases) {
    const target = item.category === 'foundation' ? rounds[0]
      : managementRound && ['case-release', 'case-timeline', 'case-budget', 'case-authz'].includes(item.id) ? managementRound
      : item.category === 'operations' ? opsRound : designRound
    target[3].push(item)
  }
  rounds.at(-1)[3].push(ownershipCase, closingCase)
  return rounds
}

function makeInterview(group, index) {
  const isAI = group.id === 'ai'
  const [company, short] = group.id === 'other' ? pick(otherCompanies, index) : [group.name, group.short]
  const role = isAI ? 'AI 应用后端' : 'Java 后端'
  const track = isAI ? 'ai-backend' : 'java-backend'
  const id = [group.id, 'backend', String(index + 1).padStart(3, '0')].join('-')
  const difficulty = index % 5 === 2 ? 'expert' : index % 3 === 1 ? 'normal' : 'hard'
  const selected = selectQuestions(group, index)
  const topics = [selected[0][3][0].topic, selected[1][3][0].topic]
  let seq = 0
  const rounds = expandRounds(group, index, selected).map(([roundType, label, time, sources]) => {
    const thinkingTime = time + (difficulty === 'normal' ? 10 : difficulty === 'expert' ? -10 : 0)
    const round = {
      roundType, label, thinkingTime,
      intro: `本轮模拟${isAI ? ' AI 应用后端' : company}${label}。${roundFocus[roundType]}评估重点是${group.style}。`,
      questions: sources.map((q) => makeQuestion(q, group, ++seq, thinkingTime)),
    }
    return { ...round, estimatedSeconds: viewingTimeSeconds([round], recordingDuration) }
  })
  const estimatedSeconds = viewingTimeSeconds(rounds, recordingDuration)
  if (estimatedSeconds <= 40 * 60) throw new Error(`${id} has only ${estimatedSeconds}s of content`)
  return {
    id, company, short, role, track, difficulty, topics, rounds, group: group.id,
    estimatedSeconds, questionCount: seq, roundCount: rounds.length, color: group.colors, number: index + 1,
    title: topics.join(' · '),
  }
}

function packChunk(interviews) {
  const definitions = []
  const references = new Map()
  const compact = interviews.map((interview) => ({
    ...interview,
    rounds: interview.rounds.map((round) => ({
      ...round,
      questions: round.questions.map(({ seq, thinkingTime, ...body }) => {
        const key = JSON.stringify(body)
        let definition = references.get(key)
        if (definition === undefined) {
          definition = definitions.length
          definitions.push(body)
          references.set(key, definition)
        }
        return { definition, seq, thinkingTime }
      }),
    })),
  }))
  return { definitions, interviews: compact }
}

const folder = new URL('../src/data/generated/', import.meta.url)
await mkdir(folder, { recursive: true })
const catalog = []
const recordings = new Map()
const record = (role, text) => {
  const id = recordingId(role, text)
  recordings.set(id, { id, role, text })
}
record('interviewer', recordingSample)
for (const group of groups) {
  const interviews = Array.from({ length: group.count }, (_, index) => makeInterview(group, index))
  await writeFile(new URL(group.id + '.json', folder), JSON.stringify(packChunk(interviews)))
  for (const { rounds, ...metadata } of interviews) {
    catalog.push(metadata)
    for (const round of rounds) {
      for (const question of round.questions) {
        for (const turn of [question, ...question.followUps]) {
          record('interviewer', turn.question)
          record('candidate', candidateReply(turn))
        }
      }
    }
  }
}
await writeFile(new URL('catalog.json', folder), JSON.stringify(catalog))
const plan = [...recordings.values()]
const available = { interviewer: {}, candidate: {} }
for (const { id, role, text } of plan) {
  if (files.has(id + '.mp3')) available[role][text] = id
}
await writeFile(new URL('recording-plan.json', folder), JSON.stringify(plan))
await writeFile(new URL('recording-index.json', folder), JSON.stringify(available))
console.log(`Generated ${catalog.length} interviews in ${groups.length} chunks`)
