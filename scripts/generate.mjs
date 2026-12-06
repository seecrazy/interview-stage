import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { candidateReply, recordingSample } from '../src/data/dialogue.mjs'
import { aiCore, aiProjects, javaCore, javaProjects } from './questions.mjs'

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
    thinkingTime,
    referenceAnswer: source.summary + source.detail,
    ...(seq % 4 ? { candidateAutoReply: source.summary } : {}),
    followUps: [...followUps, ...extra].map(([question, referenceAnswer]) => ({ question, referenceAnswer })),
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

function makeInterview(group, index) {
  const isAI = group.id === 'ai'
  const [company, short] = group.id === 'other' ? pick(otherCompanies, index) : [group.name, group.short]
  const role = isAI ? 'AI 应用后端' : 'Java 后端'
  const track = isAI ? 'ai-backend' : 'java-backend'
  const id = [group.id, 'backend', String(index + 1).padStart(3, '0')].join('-')
  const difficulty = index % 5 === 2 ? 'expert' : index % 3 === 1 ? 'normal' : 'hard'
  let seq = 0
  const rounds = selectQuestions(group, index).map(([roundType, label, time, sources]) => {
    const thinkingTime = time + (difficulty === 'normal' ? 10 : difficulty === 'expert' ? -10 : 0)
    return {
      roundType, label, thinkingTime,
      intro: `本轮模拟${isAI ? ' AI 应用后端' : company}${label}。请按${group.style}的思路展开回答。`,
      questions: sources.map((q) => makeQuestion(q, group, ++seq, thinkingTime)),
    }
  })
  const topics = [rounds[0].questions[0].topic, rounds[1].questions[0].topic]
  return {
    id, company, short, role, track, difficulty, topics, rounds, group: group.id,
    questionCount: seq, roundCount: rounds.length, color: group.colors, number: index + 1,
    title: topics.join(' · '),
  }
}

const folder = new URL('../src/data/generated/', import.meta.url)
await mkdir(folder, { recursive: true })
const catalog = []
const recordings = new Map()
const record = (role, text) => {
  const id = createHash('sha256').update(JSON.stringify(['gradio-v1', role, text])).digest('hex').slice(0, 24)
  recordings.set(id, { id, role, text })
}
record('interviewer', recordingSample)
for (const group of groups) {
  const interviews = Array.from({ length: group.count }, (_, index) => makeInterview(group, index))
  await writeFile(new URL(group.id + '.json', folder), JSON.stringify(interviews))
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
const audioFolder = new URL('../public/audio/', import.meta.url)
const files = new Set(await readdir(audioFolder).catch((error) => {
  if (error.code !== 'ENOENT') throw error
  return []
}))
const plan = [...recordings.values()]
const available = { interviewer: {}, candidate: {} }
for (const { id, role, text } of plan) {
  if (files.has(id + '.mp3')) available[role][text] = id
}
await writeFile(new URL('recording-plan.json', folder), JSON.stringify(plan))
await writeFile(new URL('recording-index.json', folder), JSON.stringify(available))
console.log(`Generated ${catalog.length} interviews in ${groups.length} chunks`)
