// Titles follow the stable scene IDs. The same starting project can lead to a different design question.
const titles = {
  bytedance: [
    '付完款，订单页怎么还显示未支付？',
    '十秒涌入十万请求，怎么只卖出五百件？',
    '支付回调乱了顺序，怎样确认钱只收了一次？',
    '仓库恢复上线，积压的消息怎么安全补发？',
    '首页突然慢了五倍，沿请求链找到堵点',
    '商品一改价，搜索结果多久能跟上？',
    '月底账面差了两笔，怎么把钱和流水对上？',
    '活动短信刷屏，怎么让交易提醒先送到？',
    '从支付回调到订单页，状态在哪一步掉队了？',
    '库存只剩一件，先挡流量还是先扣库存？',
    '一笔支付迟迟未确认，页面应该显示什么？',
    '仓库与搜索索引都在读事件，怎样保证各自能追平？',
    '网关快超时了，一笔关键请求还能等多久？',
    '批量更新商品后，怎样验证搜索和通知都已跟上？',
    '从用户投诉追回一笔差账，沿途要留哪些证据？',
    '大促同时开卖和发提醒，先保护哪条链路？',
    '订单已经提交，失效消息半路丢了怎么办？',
    '活动入口快撑不住了，怎样给下单留出余量？',
    '支付确认已落库，怎样追到下游状态更新？',
    '昨晚重放消息，今天对账为何又多了一笔？',
  ],
  alibaba: [
    '一笔支付要跨几个服务，事务边界画在哪里？',
    '履约失败以后，哪些动作可以重试？',
    '给网关加上鉴权以后，怎样守住首页体验？',
    '搜索索引要迁移，怎样边改商品边切流？',
    '从单库拆成多片，月底怎么对得上每笔账？',
    '订单状态刚变，怎样让交易提醒准确送达？',
    '订单读写分开之后，哪里才是可信状态？',
    '秒杀从预占走到支付，如何处理各步失败？',
    '付款超时以后，什么时候才能安全重试？',
    '从仓库到搜索读模型，怎样重放而不覆盖新数据？',
    '报表拖慢共享服务，网关要怎样隔离重请求？',
    '商品改动很多，怎样有节奏地推送给搜索和通知？',
    '订单退款已经确认，账本怎样留下可追溯的更正？',
    '活动通知发出前，怎样给仓库和交易系统留容量？',
    '支付成功以后，订单缓存什么时候该失效？',
    '库存预占成功，订单创建失败时怎么还回去？',
    '支付状态与搜索读模型各忙各的，如何约好更新边界？',
    '重复履约消息已经写进账本，怎么修才能留痕？',
    '首页和通知都依赖网关，故障时怎么分配额度？',
    '如何迁走订单和商品的读流量，同时保住更新顺序？',
  ],
  tencent: [
    '首页变慢了，六百毫秒的预算该花在哪？',
    '主库刚改完价格，怎么找到搜索索引落后的位置？',
    '只有少量交易对不上，怎样缩小排查范围？',
    '促销消息压住了交易提醒，系统该先救哪一边？',
    '一张订单从预占到展示，怎样避免读到旧状态？',
    '秒杀请求快要超时了，库存扣没扣该去哪查？',
    '支付事件重放了一遍，订单为什么没有重复入账？',
    '一个仓库分区一直积压，扩容为什么不管用？',
    '只有部分路由变慢，如何排除网关之外的原因？',
    '先删商品还是先停通知，旧事件能不能把数据写活？',
    '渠道没回执时，一笔差账该等还是补？',
    '通知队列积了半小时，恢复后怎样保证先后有据？',
    '顾客说钱已经扣了，怎么用一张订单追完整条链？',
    '热点商品把分片打满了，秒杀请求从哪里分流？',
    '支付、鉴权和订单状态都超时了，怎样判断哪一步成功？',
    '履约消息重试太多，怎样让搜索尽快反映真实状态？',
  ],
  other: [
    '高峰期流水积压，怎样边恢复边保证账对得上？',
    '交易提醒晚到了，如何找出是谁占满了通道？',
    '单个 Redis 分片掉线，订单页怎样保护主库？',
    '流量多出四倍，秒杀系统从哪里开始限流？',
    '渠道超时却还在扣款，怎样稳住支付链路？',
    '仓库吞吐掉了一半，哪些履约消息先处理？',
    '首页尾延迟在涨，怎么选一条低风险的降级路径？',
    '回灌商品索引时，如何留足资源继续服务用户？',
    '账本里没有这笔交易，怎样追到订单提交那一刻？',
    '大促当天，提醒通道如何给真正重要的消息留位？',
    '订单页涌入大量回源请求，怎样先保住支付确认？',
    '每秒几千人抢购，后台履约还能跟上吗？',
    '支付回调量突然翻倍，怎样挡住重复写库？',
    '仓库发出旧版本，怎样避免搜索展示错误商品状态？',
    '报表和在线请求抢资源，超时预算怎么定？',
    '商品变更大批重放，怎样恢复索引又不挤掉通知容量？',
  ],
  ai: [
    '一条退款问题，怎样从知识检索走到可信回答？',
    '手机断线后，聊天回答怎样从原处接上？',
    '客服助手从查订单到建工单，哪一步需要用户确认？',
    '换模型能省钱，怎么证明复杂投诉仍答得好？',
    '文档刚更新，知识库什么时候该切到新版本？',
    '一个请求发给哪个模型，平台怎样为选择负责？',
    '客服拿到了正确文档，为什么还可能给出错误答复？',
    '新模型答得更快，为什么网页仍迟迟不出字？',
    '政策更新后，客服助手怎样避免按旧规则建工单？',
    '试验模型整体得分更高，该把哪些流量交给它？',
    '表格 PDF 入库成功，为什么用户还是搜不到？',
    '模型写到一半超时了，备用模型还能接手吗？',
    '准备上线知识助手，哪些评测样本最能暴露问题？',
    '知识片段已准备好，首字节还在等谁？',
    '工具调用超时却可能已成功，助手该怎么往下走？',
    '客服换了模型，如何区分是证据没给足还是模型没读懂？',
    '文档被撤回之后，正在生成的引用该怎么处理？',
    '备用模型更便宜，哪些工具任务仍然得留给主模型？',
    '从解析 PDF 到回答带证据，怎么验收整条链路？',
    '主模型排队到八秒，如何救回交互首字时间？',
    '客服已经找到政策，什么时候才可以替用户执行？',
    '模型换代后首字慢了，如何拆开速度和质量验收？',
    '权限刚被撤回，为什么要在检索和执行时各查一次？',
    '低成本模型带来更多重试，怎样算清每次任务的账？',
    '短问答和长文档抢推理资源，怎样两边都能用？',
    '答案实时滚出来了，如何确保每一条引用都站得住？',
    '工具还没回执，助手可以先把执行结果告诉用户吗？',
    '测试通过了，为什么还要对写操作单独放量？',
    '换了文档解析器，怎样在灰度里抓到漏掉的表格？',
    '索引和模型一起升级，怎样知道质量变化来自哪一层？',
    '十万份文档和十五万轮对话，怎样为问答链路划预算？',
    '客服流断在审批前，重连之后怎样安全恢复？',
  ],
}

const openings = {
  orders: '用户刚付完钱，重新打开订单详情却还看到「待支付」。沿着订单的一次写入和两次读取，先弄清哪个状态可以信，再看缓存失效如果漏掉一条消息会发生什么。',
  flash: '活动只有五百件库存，入口却在十秒内收到十万次点击。先追一件商品从抢购到下单的经历，再把同样的并发约束带进数据库、队列和流量保护。',
  payments: '支付平台已经有了交易记录，回调却可能迟到、重复，甚至退款先于支付通知到达。拿一笔订单把权威状态、重复提交和最终对账串起来。',
  delivery: '订单已受理，仓库却因故障暂时收不到履约消息。先沿一条消息看看它会在哪儿卡住，再推演仓库恢复后怎样按优先级追账和补发。',
  gateway: '首页原本很快，多了一次同步鉴权后，最慢的一批请求开始等接近一秒。跟着一次慢请求往里走，看看预算在哪一跳花完，以及哪些服务仍值得优先保护。',
  'search-sync': '运营改了商品价格，用户从搜索页点进详情却看见两个数字。跟着一次数据变更走到索引生效，再追问回灌、删除和线上切换该怎样配合。',
  balances: '财务说日结少了两笔，系统总额却看不出是哪里出错。先把一笔交易在两边的记录找到，再讨论重复通知、状态冲突和补账如何留下证据。',
  notifications: '一次活动推送卡住了通道，新的交易提醒迟迟送不到。先从排在队列里的两条通知入手，拆出业务优先级、实际送达与失败后的恢复策略。',
  rag: '用户问「这笔订单还能退吗」，知识助手给了一条看起来相关的引用。先验证引用能不能支持答案，再顺着问题回查文档版本、权限、检索和生成。',
  'chat-stream': '模型已经写了半句，手机恰好切了一次网络。顺着一次生成从排队到渲染，看看哪里可以重放、哪里需要取消，以及客户为哪部分用量付费。',
  'agent-tools': '客服助手查到了订单，下一步准备为用户创建工单。把读操作、授权、执行和回执拆开，再推演用户重连或者工具超时时如何继续。',
  'eval-rollout': '团队准备换用便宜一些的客服模型。先拿一条简单 FAQ 和一条复杂投诉做对照，再把质量、用量和真实用户体验带进灰度决策。',
  'doc-ingest': '新政策传进了知识库，搜索结果却还引用昨天的条款。追踪一个文档版本怎样完成解析、分块和索引发布，再检查删除和失败恢复。',
  'model-router': '平台接了三个模型。一个响应快，一个擅长工具调用，一个适合长文档。让一条真实请求走过筛选、准入和计量，再看故障时何时值得换路。',
}

function chapter(id, title, intro, questionIds) {
  return { id, title, intro, questionIds: questionIds.split(' ') }
}

const javaChapters = [
  chapter('runtime', '请求进了 JVM 以后', '刚才在看一条完整链路。现在进到一个服务实例，看看线程怎样访问共享状态、哪里会等锁，以及等待时靠什么证据定位。', 'jmm chm pool gc case-locks'),
  chapter('database', '数据库怎样查、怎样写', '服务接住请求以后，要知道数据库扫了哪些记录、读到的是哪一版、事务从哪里开始。最后拿一条列表查询，用真实扫描量检验判断。', 'index mvcc spring case-sql'),
  chapter('code', '把约束写进代码', '用小规模输入跑一遍再谈复杂度。下面几题把前面的容量与并发约束落实到淘汰、窗口、排序和加载合并。', 'lru case-idempot-cache window top-k case-merge case-rank'),
  chapter('state', '一次更新怎样穿过服务边界', '把视野从一条 SQL 放到整条业务链。依次追问状态由谁确认、消息怎么出去，以及重复或乱序到达以后怎样收敛。', 'flash payments orders outbox kafka delivery search-sync notifications balances case-order-boundary case-broker case-event-disorder case-settlement'),
  chapter('incidents', '线上哪里慢了，先救哪里', '现在已经有用户受影响。用同一条请求的日志、指标和调用链缩小范围，再选能快速验证的止损动作。', 'gateway trace timeout case-threadbudget case-memory redis-hot case-redis-failover case-timeline'),
  chapter('architecture', '链路放大后，哪些边界要重画', '流量和数据一起长大时，先找会被压穿的资源，再讨论模型怎么拆、数据怎么搬、可用区怎么切。每个方案都要能说清恢复条件。', 'feed shard case-backfill case-regions quota case-budget case-capacity case-fulfilment case-authz'),
]

const aiChapters = [
  chapter('runtime', '先看服务和数据库底座', '模型调用前后都还有普通后端工作。弄清任务在哪里排队、数据库在读哪一版，以及连接断开后资源怎么归还。', 'jmm chm pool gc index mvcc spring'),
  chapter('knowledge', '一条回答，证据从哪里来', '先跟着一个文档从上传到可搜索，再跟着一个问题找候选、排证据、核对引用。只要其中一环不稳，最终回答就可能看似合理却答错。', 'doc-ingest index-ai chunking case-ingest pgvector ann hybrid acl rerank case-ann-migration rag citations case-rag-evidence'),
  chapter('streaming', '看见首字，也要看见请求结束', '证据和上下文准备好之后，浏览器要逐步看到结果。顺着字节分片、网关缓冲和断线重放走一遍，再看怎么分辨上游慢和下游慢。', 'chat-stream sse case-stream-parser case-sse-gateway observ-ai'),
  chapter('actions', '助手从回答走向执行', '读到了正确证据，只是完成了问答。接下来让助手真动一次订单或工单，看看参数、授权和工具回执怎样在超时后仍能对上。', 'agent-tools schema case-structured tool-contract agent-platform case-agent-workflow case-authz'),
  chapter('routing', '把时间、上下文和额度算清楚', '检索、生成和工具共享同一份请求预算。这里把预算拆到上下文、模型路由和租户资源，再推演高峰时哪些请求要优先保住。', 'budget case-prompt-budget cache-ai model-router gateway-ai quota case-budget case-capacity case-inference-incident case-fallback-ai'),
  chapter('evaluation', '上线前后，怎样知道改动真的更好', '最后回到真实用户的任务。用固定样本比新旧版本，用失败切片找退化，再决定该放量、停下来排查，还是先切回。', 'eval-rollout prompt-version eval feedback case-model-rollout safe-ai case-backfill case-timeline'),
]

const delivery = chapter('delivery', '交给线上以后，怎样把结果说清楚', '方案走到发布这一步，要能拿出对照、说明谁受影响、准备好回滚。最后回到候选人的实际贡献，以及入职后值得追问的问题。', 'case-traffic-experiment case-release case-delivery-ownership case-closing')

const plans = {
  java: [
    ['basics', '项目和基本功', ['opening', 'runtime', 'database', 'code']],
    ['scenarios', '一致性与故障推演', ['state', 'incidents']],
    ['design', '系统设计与交付', ['architecture', 'delivery']],
  ],
  tencent: [
    ['basics', '项目、原理与手撕', ['opening', 'runtime', 'database', 'code']],
    ['scenarios', '从业务链路到线上设计', ['state', 'incidents', 'architecture', 'delivery']],
  ],
  ai: [
    ['basics', '问答链路和后端基本功', ['opening', 'runtime', 'knowledge', 'streaming']],
    ['design', '工具执行、推理预算与上线', ['actions', 'routing', 'evaluation', 'delivery']],
  ],
}

const roundIntros = {
  scenarios: '现在让这条链路出现积压、超时或乱序。先用证据定位，再决定怎么止损、怎样恢复。',
  design: '把问题搬到真实流量和团队交付里。说清资源怎么分、失败后谁接手，以及上线成功要看哪些证据。',
}

export function planInterview(group, index, initial, roundTimes, sources) {
  const opening = openings[initial.id]
  const title = titles[group][index]
  if (!title || !opening) throw new Error(`Missing editorial context for ${group} #${index + 1}`)

  const topics = new Map(sources.map(source => [source.id, source]))
  const chapters = new Map()
  const orderedChapters = [chapter('opening', '先把项目说清楚', '读完这个案例，试着画出谁接住请求、谁改动状态，以及用户最后能看见什么。后面的题会沿着这几个节点继续追问。', initial.id),
    ...(group === 'ai' ? aiChapters : javaChapters), delivery]
  for (const section of orderedChapters) {
    const questions = section.questionIds.flatMap(id => {
      const source = topics.get(id)
      if (!source) return []
      topics.delete(id)
      return [source]
    })
    if (questions.length) chapters.set(section.id, { ...section, questions })
  }
  if (topics.size) throw new Error(`Unplaced topics in ${group} #${index + 1}: ${[...topics.keys()].join(', ')}`)

  const rounds = (plans[group] ?? plans.java).map(([roundType, label, ids], roundIndex) => ({
    roundType,
    label: `${['一面', '二面', '三面'][roundIndex]} · ${label}`,
    intro: roundType === 'basics' ? opening : roundIntros[roundType],
    time: roundTimes[roundIndex],
    chapters: ids.flatMap(id => chapters.has(id) ? [chapters.get(id)] : []),
  }))
  if (rounds.flatMap(round => round.chapters.flatMap(section => section.questions)).length !== sources.length) {
    throw new Error(`Round plan does not cover all topics in ${group} #${index + 1}`)
  }
  return { title, opening, rounds }
}
