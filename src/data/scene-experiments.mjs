/** @typedef {{ lines: string[], passed: boolean }} ExperimentResult */

/** @type {Record<string, (guarded: boolean) => ExperimentResult>} */
export const sceneExperiments = {
  'bytedance-backend-001': guarded => {
    const sourceVersion = 41
    const confirmedVersion = 42
    let cachedVersion = undefined
    const versionFloor = guarded ? confirmedVersion : 0
    if (sourceVersion >= versionFloor) cachedVersion = sourceVersion
    const shown = cachedVersion ?? confirmedVersion
    return {
      lines: ['旧读先拿到 v41；失效 v42 清空缓存', `回填时水位 ${versionFloor}；缓存 ${cachedVersion === undefined ? '空' : `v${cachedVersion}`}`, `确认页最终读到 v${shown}（预期至少 v42）`],
      passed: shown >= confirmedVersion,
    }
  },
  'bytedance-backend-002': guarded => {
    let available = 1
    const requests = [{ id: 'A', snapshot: available }, { id: 'B', snapshot: available }]
    const accepted = []
    for (const { id, snapshot } of requests) {
      const stockAtCheck = guarded ? available : snapshot
      if (stockAtCheck < 1) continue
      available--
      accepted.push(id)
    }
    return {
      lines: ['初始库存 1；A 和 B 读取时都看到了 1', guarded ? '每次写入检查当前库存' : '每次写入只用先前读取的库存', `成功预占 ${accepted.join('、')}；剩余库存 ${available}（预期只发一个资格）`],
      passed: available === 0 && accepted.length === 1,
    }
  },
  'bytedance-backend-003': guarded => {
    const events = [{ id: 'E1', refund: 'R1', amount: 3000 }, { id: 'E2', refund: 'R2', amount: 7000 }, { id: 'E3', refund: 'R1', amount: 3000 }]
    const ledger = new Map()
    for (const event of events) {
      const key = guarded ? event.refund : event.id
      if (!ledger.has(key)) ledger.set(key, event.amount)
    }
    const total = [...ledger.values()].reduce((sum, amount) => sum + amount, 0)
    return {
      lines: ['已付 10000 分；收到 E1/R1、E2/R2、E3/R1', `分录按${guarded ? '退款号' : '事件号'}写入，得到 ${ledger.size} 条`, `累计退款 ${total} 分，净额 ${10000 - total} 分（预期两条分录，净额 0）`],
      passed: ledger.size === 2 && total === 10000,
    }
  },
  'tencent-backend-002': guarded => {
    const submitted = Array.from({ length: 10 }, (_, i) => 100 + i)
    const successful = submitted.filter(offset => offset !== 102)
    const next = guarded ? submitted.find(offset => !successful.includes(offset)) : Math.max(...successful) + 1
    return {
      lines: ['发送 offset 100–109；102 返回 429，其余处理成功', `发给 Kafka 的下次读取位点为 ${next}`, next === 102 ? '重启会重新读取 102，再幂等重放后续记录' : '重启从 110 读起，102 的业务写入被跳过'],
      passed: next === 102,
    }
  },
  'ai-backend-001': guarded => {
    const policies = [
      { version: 'v3', from: '2026-01-01', until: '2026-06-01', limit: 15 },
      { version: 'v4', from: '2026-06-01', until: '2027-01-01', limit: 7 },
    ]
    const signed = '2026-06-01'
    const elapsedDays = 9
    const selected = guarded ? policies.find(policy => policy.from <= signed && signed < policy.until) : policies[0]
    const eligible = elapsedDays <= selected.limit
    return {
      lines: ['候选按召回顺序排列：v3（15 天）、v4（6 月 1 日生效，7 天）', `6 月 1 日签收，按${guarded ? '签收时适用的版本' : '排序第一条'}选用 ${selected.version}`, `签收已 9 天，规则上限 ${selected.limit} 天 → ${eligible ? '可退' : '已超期'}（预期已超期）`],
      passed: !eligible && selected.version === 'v4',
    }
  },
  'ai-backend-002': guarded => {
    const history = [13, 14, 15, 16]
    const atHandoff = 17
    const afterSubscribe = 18
    const replay = [...history]
    if (guarded) replay.push(atHandoff)
    replay.push(afterSubscribe)
    const contiguous = replay.every((seq, index) => seq === 13 + index)
    return {
      lines: ['客户端已应用 #12，历史查询返回 #13–16', '#17 恰好在重放与接入实时流的交接点到达', `客户端收到 ${replay.map(seq => `#${seq}`).join('、')}（预期 #13–18 连续）`],
      passed: contiguous && replay.length === 6,
    }
  },
}
