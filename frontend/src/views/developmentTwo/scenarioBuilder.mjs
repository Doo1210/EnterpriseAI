import { blankObject, mounts, operators } from './objects.mjs'
import { normalizeNumbers } from './numbers.mjs'
import { planReuse } from './scenarioReuse.mjs'

// 与项目 JSON 的长度约束一致，截断时不要拆开代理对。
const clip = (value, length) => value.slice(0, length).replace(/[\uD800-\uDBFF]$/, '').trim()
const punctuation = /[,，。;；、!?！？\n]/
const strip = value => value.replace(/^[\s「『“"'【《]+|[\s」』”"'】》]+$/g, '')
const first = value => strip(value.split(punctuation)[0])
const exclusions = /(?:无需|不要|不需要|不做|不用|不加|不建|不开发|不提供|不包含|禁止|取消|去掉|排除)[^,。;\n]*/g

function titles(request) {
  const named = request.match(/(?:项目名(?:称)?|项目(?:取名|命名为|叫)|命名为)\s*[:：为叫]?\s*([「『“"【《]?[^」』”"】》,，。;；\n]+)/)?.[1]
  const lead = request.split(punctuation).map(first).find(Boolean) || ''
  const topic = lead.replace(/^(?:请(?!假|款|购|求)|帮我|我要|我想要?|我需要|想要?|希望|需要|开发|设计|实现|创建|搭建|新建|做|一个|一套|个|一款|用于|关于|\s)+/, '')
    .split(/助理|助手|智能体|项目|[，。]/)[0]
  const name = clip(strip(named || '') || strip(topic) || '场景开发', 24)
  return { name, subject: clip(name.replace(/(?:助理|助手|智能体|项目)$/, '') || name, 20) }
}

const comparisons = {
  gte: ['大于等于','大于或等于','不低于','不少于','至少','达到','>=','≥'],
  lte: ['小于等于','小于或等于','不高于','不超过','至多','<=','≤'],
  gt: ['大于','超过','高于','多于','超出','>'],
  lt: ['小于','不足','低于','少于','<'],
  eq: ['等于','==','='],
}
const quantity = /([+-]?\d+(?:\.\d+)?)\s*(元|件|台|条|个|分|天|小时|%|℃|°C|度|级|次|人|箱|公斤|米|字符|字)?/
const condition = new RegExp('(' + Object.values(comparisons).flat().join('|') + ')\\s*' + quantity.source)
const trailing = new RegExp(quantity.source + '\\s*(以上|以下|以内)')
function branch(text) {
  const value = first(text.replace(/^[\s,，:：]*(?:(?:时|则|就|的|需要|应当|应)[\s,，:：]*)*/, ''))
  return /工作台|插件|侧栏|扩展/.test(value) ? '' : clip(value, 32)
}
function readCondition(text) {
  text = text.replace(trailing, (_, number, unit, word) =>
    (word === '以上' ? '不低于' : '不超过') + number + (unit || ''))
  const match = condition.exec(text)
  if (!match) return
  const [, word, number, unit] = match
  const limit = Number(number)
  if (!Number.isFinite(limit) || Math.abs(limit) > Number.MAX_SAFE_INTEGER) return
  const operator = Object.keys(comparisons).find(key => comparisons[key].includes(word))
  const remaining = text.slice(match.index + match[0].length)
  const [yes, no = ''] = remaining.split(/否则|不然|其余|其他情况|反之/)
  return { limit, operator, unit, before: text.slice(0, match.index), yes:branch(yes), no:branch(no), more:condition.test(remaining)||trailing.test(remaining) }
}

const metrics = [
  [/优先级|紧急程度|派单/, '优先级', 'priority', 2, 'gt', '紧急派单', '排队处理'],
  [/库存|余量|存量|补货/, '库存', 'stock', 10, 'lt', '提醒补货', '库存正常'],
  [/金额|费用|预算|采购|报销|付款/, '金额', 'amount', 5000, 'gt', '转主管审批', '直接通过'],
  [/温度|温控/, '温度', 'temperature', 80, 'gt', '触发告警', '温度正常'],
  [/天数|请假|时长|逾期/, '天数', 'days', 3, 'gt', '转主管审批', '直接通过'],
  [/评分|分数|得分/, '评分', 'score', 60, 'lt', '转人工复核', '通过'],
  [/数量|件数/, '数量', 'quantity', 10, 'gt', '转人工复核', '直接通过'],
]

// 流程编辑器只支持单个数值判断。优先选用条件邻近的字段，工具原样返回输入。
function numericPath(text, subject, rule, notes) {
  const field = rule?.before.split(punctuation).at(-1) || ''
  const metric = metrics.find(([re]) => re.test(field)) || metrics.find(([re]) => re.test(text))
  const [, label, inputKey, base, op, positive, negative] = metric ||
    [null, clip(field.replace(/^(?:当|如果|若)/, '') || '数值', 8), 'value', 10, 'gt', '转人工复核', '直接通过']
  const { operator = op, limit = base, unit = inputKey === 'amount' ? '元' : '' } = rule || {}
  const yes = rule?.yes || positive
  const no = rule?.no || negative
  const delta = inputKey === 'amount' && limit >= 1000 ? 1000 : 1
  const example = String(operator === 'gt' ? limit + delta : operator === 'lt' ? limit - delta : limit)
  const test = label + operators[operator] + ' ' + limit + unit
  if (!rule) notes.push('暂按' + test + '判断，可在工作流中修改。')
  const ticket = inputKey === 'priority' && /报修|维修|故障|工单/.test(text)
  const procurement = inputKey === 'amount' && /采购/.test(text)
  const topic = procurement ? '采购申请' : ticket ? '工单' : subject
  const flowName = (ticket ? '优先级派单' : subject) + '流程'
  const prompt = (ticket ? '机床故障停机需要报修' : procurement ? '请审批采购申请' : '请检查' + subject) + '，' + label
  // 项目名可能含有产品编号，沿用对话联调的显式字段写法以避免数字歧义。
  const sample = prompt + (/[0-9]|目标|编号|设备$|机床$|工单$/.test(prompt) ? '，' + inputKey + ' = ' : ' ') + example + (unit ? ' ' + unit : '')
  const trigger = ticket ? '优先级，紧急，停机，派单' : [...new Set([subject, label, topic])].join('，')
  return {
    sample,
    skill: { name: ticket ? '优先级评估' : topic + '核对', trigger,
      text: '核对' + topic + '中的' + label + '，缺失时请用户补充。按「' + flowName + '」的当前规则判断并反馈结果。' },
    tool: { name: '提取' + (procurement ? '采购' : '') + label, text: '读取并原样返回' + label + (unit ? '，单位为' + unit : '') + '。', inputKey, inputType: 'number', key: inputKey, example },
    flow: { name: flowName, inputKey, operator, limit, yes, no },
  }
}

function pluginsFor(text, subject) {
  const entries = []
  const prefix = subject.replace(/(?:审批|审查|报修|工作台|会话扩展|资源扩展|连接器)$/, '') || subject
  for (const [type, pattern, key] of [
    ['工作台', /工作台/, 'objectId'],
    ['资源扩展', /资源扩展|资源库目录|资源详情/, 'resourceId'],
    ['会话扩展', /会话扩展|会话侧栏|对话侧栏|会话顶部|消息操作|输入区/, 'messageId'],
    ['连接器', /连接器/, 'connectionId'],
  ]) {
    if (!pattern.test(text)) continue
    const mount = mounts[type].find(value => text.includes(value)) || mounts[type][0]
    const name = type === '会话扩展' && /审查结果/.test(text) ? '审查结果' : prefix + type
    entries.push({ type, mount, name, key, text: '查看' + name, description: '在' + mount + '打开' + name + '。' })
  }
  return entries
}

// 未识别到特定领域时，保留用户给出的操作名。回显工具仅检查输入，不模拟查询结果。
function customPaths(text, subject, description, reuse, declared) {
  const tasks = text.split(punctuation)
    .map(value => value.replace(/^(?:先|再|然后|还要|并|自动|需要|可以|能够|\s)+/, '').trim())
    .filter(value => /^(查询|检索|核对|检查|统计|提取|归纳|汇总|总结|生成|整理|分析|识别|对比|导出|发送|推荐|记录|匹配|翻译).+/.test(value)
      && !/插件|工作台|侧栏|扩展/.test(value) && value.length <= 20)
  const names = tasks.length ? [...new Set(tasks)].slice(0, 3) : (reuse.length || declared.length) ? [] : [subject + '处理规范']
  return names.map((name, index) => {
    const sample = tasks.length ? '请' + name : '请协助处理' + subject
    const skill = { name, trigger: tasks.length ? name + '，' + name.slice(2) : subject,
      text: '按场景需求' + (tasks.length ? name : '核对输入信息') + '，必要时追问，分项说明结果和待确认事项。\n' + description }
    const tool = ![...reuse,...declared].some(o=>o.kind==='tool') && (/查询|检索/.test(name) || (index === 0 && /工具|对接|接口|连接器/.test(text))) ? {
      name: (tasks.length ? name : subject) + '输入', inputKey: 'query', key: 'query', inputType: 'string', text: '回显用户提交的' + subject + '请求，供联调核对输入。', example: sample,
    } : undefined
    return { sample, skill, tool }
  })
}

// 用户明确写出类型和名称时，未匹配的条目也要保留为对应类型，不能用一个通用技能代替。
function namedNeeds(text) {
  const types = { 技能:'skill', 工具:'tool', 工作流:'flow' }
  const result = []
  for(const m of text.matchAll(/(技能|工具|工作流)\s*[「“"【]([^」”"】\n]+)[」”"】]|[「“"【]([^」”"】\n]+)[」”"】]\s*(技能|工具|工作流)/g)){
    const name = clip(m[2] || m[3],32)
    const kind = types[m[1] || m[4]]
    if(name && !result.some(o=>o.name===name && o.kind===kind)) result.push({kind,name})
  }
  return result
}

function summarize(assistant, items) {
  const names = entries => entries.map(item => '「' + item.name + '」').join('、')
  const skills = items.filter(o => o.kind === 'skill')
  const flows = items.filter(o => o.kind === 'flow')
  const plugins = items.filter(o => o.kind === 'plugin')
  let message = '已创建项目并配置「' + assistant.name + '」。'
  const independent = skills.filter(skill => !skill.toolId)
  if (independent.length) message += '已添加' + names(independent) + '技能。'
  for (const skill of skills.filter(skill => skill.toolId)) {
    const tool = items.find(o => o.id === skill.toolId)
    const flow = flows.find(o => o.toolId === skill.toolId)
    message += '技能「' + skill.name + '」调用「' + tool.name + '」' + (flow ? '，由「' + flow.name + '」判断结果' : '') + '。'
  }
  const other = items.filter(o=>o.kind==='tool' && !skills.some(s=>s.toolId===o.id))
  if (other.length) message += '已添加工具' + names(other) + '。'
  const separate=flows.filter(flow=>!skills.some(s=>s.toolId && s.toolId===flow.toolId))
  if (separate.length) message += '已添加工作流' + names(separate) + '。'
  if (plugins.length) message += names(plugins) + '已关联此助理。'
  return message
}

export function buildScenario(request, catalog = []) {
  const description = clip(request.trim(), 240)
  const source = normalizeNumbers(request).trim()
  const excluded = (source.match(exclusions) || []).join('，')
  const text = source.replace(exclusions, '')
  const { name, subject } = titles(text)
  const notes = []
  const paths = []
  const {direct, fillGaps} = planReuse(text,catalog,notes)
  const declared = namedNeeds(text)
  const rule = readCondition(text)
  if (rule?.more) notes.push('当前工作流仅按第一个数值条件判断，其他条件需要单独配置并验证。')
  const hasDescription = /故障描述|报修描述|工单描述/.test(text) && !/工具|工作流/.test(excluded)
  const lengthRule = hasDescription && rule?.unit?.startsWith('字') ? rule : null
  if (hasDescription) {
    const example = lengthRule ? '机床进给轴出现异常振动，已停机等待报修' : '机床故障停机需要报修'
    paths.push({
      sample: example,
      skill: { name: '故障描述核对', trigger: '故障，报修，工单', text: '检查故障描述，确认设备、现象和影响。缺少信息时请报修人补充。' },
      tool: { name: '统计描述字数', inputKey: 'summary', key: 'count', operation: 'length', inputType: 'string', text: '统计本次报修消息的字符数。', example },
      flow: { name: '故障描述检查', inputKey: 'summary', operator: lengthRule?.operator || 'gte', limit: lengthRule?.limit ?? 6,
        yes: lengthRule?.yes || '描述长度达标', no: lengthRule?.no || '补充故障描述' },
    })
    notes.push(lengthRule ? '描述字数按整条消息计算。' : '故障描述暂按消息长度至少 6 字判断，尚未校验具体内容。')
  }
  const needsFlow = ![...direct,...declared].some(r=>r.kind==='flow') && /派单|优先级|紧急程度|工作流|审批|告警|报警|预警|补货/.test(text)
  if (!lengthRule && (rule || needsFlow) && !/工作流/.test(excluded)) {
    if (rule && (!rule.yes || !rule.no)) notes.push('未明确的工作流分支使用示例结果，请核对两个分支。')
    paths.push(numericPath(text, subject, rule, notes))
  } else if (/合同|条款/.test(text)) {
    paths.push({ sample: '请审查合同中的必填条款', skill: {
      name: '条款核对', trigger: '合同，条款', text: '核对合同主体、履约期限、价款及付款方式，逐项引用原文并标明缺失条款。',
    } })
    if (/风险/.test(text)) paths.push({ sample: '请审查合同中的必填条款和风险项', skill: {
      name: '风险识别', trigger: '风险，违约', text: '标注合同中权责不对等、违约责任不明的条款，列出原文和待复核事项。',
    } })
  }
  if (!paths.length) {
    paths.push(...customPaths(text, subject, description, direct, declared))
  }
  for (const {kind,name} of declared) {
    if (paths.some(p=>p[kind]?.name===name)) continue
    const sample='请使用'+name+(kind==='flow'?'，数值 12':'')
    const entry = kind==='skill' ? {name, trigger:name, text:'按场景要求执行'+name+'。\n'+description} :
      kind==='tool' ? {name, inputKey:'query', key:'result', text:'回显输入，待接入业务接口。',example:sample} : {name}
    paths.push({[kind]:entry, sample})
  }
  const reused = fillGaps(paths, rule)
  if (paths.some(p=>p.flow && p.flow.limit===undefined)) notes.push('新建工作流暂用示例条件和分支，请按业务规则配置。')
  if (paths[0]?.skill?.name === subject + '处理规范') notes.push('先按场景创建基础技能。请补充触发词、业务规则和处理步骤。')
  if (!/工具/.test(excluded) && paths.some(path => path.tool?.inputKey==='query')) notes.push('工具暂时回显输入，业务接口待接入。')

  const assistant = { ...blankObject('assistant', 'assistant', subject + '助理'), description,
    text: '你是' + subject + '助理。根据用户的请求选择相关能力，缺少信息时先询问，说明判断依据和下一步。'
      + (paths.some(path => path.flow) ? '如规则有调整，判断条件和处理结果以工作流的当前配置为准。' : '')
      + '\n初始场景需求\n' + request.trim() }
  // 技能、工作流按 ID 引用。复用工具沿用助理工具开关，仅在方案中标出所选工具。
  assistant.resourceIds = reused.filter(r=>r.kind!=='tool').map(r=>r.id)
  assistant.plannedToolIds = reused.filter(r=>r.kind==='tool').map(r=>r.id)
  const items = [assistant]
  function add(kind, config) {
    const { name: original, type } = config
    const id = kind + '-' + items.length
    const name = items.some(o => o.name === original) ? original + ' ' + items.length : original
    const item = { ...blankObject(kind, id, name, type), ...config, name }
    items.push(item)
    if (kind !== 'plugin') assistant[kind + 'Ids'].push(id)
    return id
  }
  let sample = paths.filter(p=>p.skill || p.flow || p.tool).at(-1)?.sample || ''
  for (const { skill, tool, flow, sample: example, libraryToolId='' } of paths) {
    const toolId = tool && !/工具/.test(excluded) ? add('tool', tool) : ''
    if (skill) add('skill', { ...skill, example, toolId, libraryToolId })
    if (flow) {
      add('flow', { ...flow, toolId, libraryToolId })
      if ((!toolId || !skill) && !sample.includes(flow.name)) sample += '，请运行' + flow.name
    }
  }
  for (const plugin of pluginsFor(text, subject)) add('plugin', { ...plugin, assistantId: assistant.id })
  const summary = (reused.length ? '已从资源库复用 ' + reused.length + ' 项能力，项目内还需开发 ' + items.length + ' 个对象。' :
    '资源库中未找到可以直接复用的能力。') + summarize(assistant, items)
  return { name, description, items, sample, notes, summary, reused }
}
