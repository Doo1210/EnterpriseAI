import { clone, order, editorDefaults, abilityKinds } from './project.mjs'

export const mounts = {
  工作台: ['工作区侧栏', '工作台工具栏'],
  资源扩展: ['资源库目录', '资源详情', '助理配置'],
  会话扩展: ['会话侧栏', '会话顶部', '消息操作', '输入区'],
  连接器: ['连接器目录', '助理配置'],
}
export const locations = {
  工作台: { description:'业务对象与工作台会话绑定，专属工具只在该工作台内可用。', sample:'A-102', preset:['工艺卡详情', '工艺卡 A', 'cardId'] },
  资源扩展: { description:'成员开启扩展后显示资源入口，引用具体资源须另行校验权限。', sample:'R-01', preset:['知识库详情', '工艺标准库', 'libraryId'] },
  会话扩展: { description:'成员开启后在自己的普通会话和工作台会话中可用。这里选择的助理仅用于预览。', sample:'message-42', preset:['会话侧栏', '主轴套图纸', 'drawingId'] },
  连接器: { description:'按助理启停，实际调用前还需校验成员授权及连接凭据。', sample:'M-21', preset:['物料查询', '物料 M-204', 'partId'] },
}

export const descriptions = {
  assistant: '编写人格，选择技能、工具和工作流',
  skill: '编写 SKILL.md，关联配套工具',
  tool: '定义输入、处理方式和输出字段',
  flow: '编排工具调用、条件判断和分支',
  plugin: '配置工作台、资源扩展、会话扩展或连接器',
}

export function blankObject(kind, id, name, type = '工作台') {
  const defaults = {
    assistant: { text: '' },
    skill: { text: '', toolId: '' },
    tool: { text: '', inputKey: 'input', key: 'result', operation: 'echo' },
    flow: { inputKey: 'value', toolId: '', limit: 10, yes: '转人工复核', no: '直接通过' },
    plugin: { type, mount: mounts[type]?.[0], key: 'objectId', text: name, assistantId: '' },
  }
  return { id, name, kind, ...editorDefaults(kind), ...defaults[kind] }
}

function example(kind, id, name, config = {}) {
  return { ...blankObject(kind, id, name, config.type), ...config }
}

const assistant = [
  example('assistant', 'service', '工单分派助理', {
    text: '根据工单内容核对必填项，先列出缺失信息，再给出工单分派建议。',
    toolIds: ['size'], skillIds: ['screen'],
  }),
  example('skill', 'screen', '工单初筛规范', { trigger:'报修，工单，故障', example:'机床故障需要报修', text: '核对设备编号、故障现象和联系方式。\n缺少信息时，先向提交人询问。', toolId: 'size' }),
  example('tool', 'size', '统计文本长度', { text: '计算工单描述的字符数。', inputKey: 'summary', operation: 'length', key: 'count' }),
]
const plugin = [
  example('plugin', 'ticket', '维修工作台', { text: '打开工单', key: 'ticketId' }),
  example('plugin', 'asset', '设备台账', { text: '查看设备', type: '资源扩展', key: 'deviceId' }),
  example('plugin', 'reply', '工单摘要', { text: '生成摘要', type: '会话扩展', key: 'messageId' }),
]
const flow = example('flow', 'route', '工单分派流程', { inputKey: 'priority', limit: 2, yes: '紧急派单', no: '排队处理' })
// 预置项目演示同一个助理的两条业务路径，新建模板保留精简的起步配置。
export const ticketDemo = [
  { ...clone(assistant[0]), skillIds:['screen','priority-check'], toolIds:['size','priority-score'], flowIds:['description-check','route'] },
  ...clone(assistant.slice(1)),
  example('skill','priority-check','优先级评估规范',{ trigger:'紧急，停机，优先级', example:'设备停机，请评估优先级', text:'核对停机影响，按报修单上的紧急程度评分派单。',toolId:'priority-score' }),
  example('tool','priority-score','计算优先级得分',{inputType:'number',inputKey:'priority',operation:'double',key:'score',text:'将工单紧急程度数值翻倍。',example:'2'}),
  example('flow','description-check','故障描述检查',{toolId:'size',inputKey:'summary',limit:6,yes:'信息完整',no:'补充故障描述'}),
  { ...clone(flow),toolId:'priority-score' },
]
export const templates = { blank: [], assistant, plugin }
export const samples = [...assistant, flow, ...plugin].map(item => {
  // 单个样例拷入项目时，引用要由开发者从当前项目重新选择。
  const local = clone(item)
  for (const key of ['assistantId','toolId']) if (key in local) local[key] = ''
  if (local.kind === 'assistant') for (const kind of abilityKinds) local[kind+'Ids'] = []
  return local
})

export function transform(tool, value) {
  if (tool.operation === 'length') return [...String(value)].length
  if (tool.operation === 'double') return String(value).trim() ? Number(value) * 2 : NaN
  return value
}
const field = /^[a-zA-Z_][a-zA-Z0-9_]*$/
export function objectIssue(item) {
  if (!item.name.trim()) return '请填写名称'
  if (item.kind === 'assistant' && [...item.text].length > 20000) return '人格不能超过 20,000 个字符'
  if (item.kind !== 'flow' && !item.text.trim()) {
    return '请填写' + ({ assistant:'人格', skill:'技能指令', tool:'工具说明', plugin:'入口名称' })[item.kind]
  }
  if ('inputKey' in item && !field.test(item.inputKey)) return '请填写有效的输入字段名'
  if ('key' in item && !field.test(item.key)) return '字段名称须以字母或下划线开头，只含英文、数字和下划线'
  if (item.kind === 'flow') {
    if (!Object.hasOwn(operators, item.operator)) return '请选择比较方式'
    if (!Number.isFinite(item.limit)) return '请填写判断阈值'
    if (!item.yes.trim() || !item.no.trim()) return '请填写两个分支的结果'
  }
  if (item.kind === 'plugin' && !mounts[item.type]?.includes(item.mount)) return '请指定挂载位置'
  return ''
}

export function references(item, pool) {
  return order.flatMap(kind => {
    const ids = item[kind+'Ids'] ?? (item[kind+'Id'] ? [item[kind+'Id']] : [])
    return ids.map(id=>pool.find(o => o.kind===kind && o.id===id)).filter(Boolean)
  })
}

// 只检查当前入口能到达的对象，允许项目中保留无关的草稿。
export function dependencies(item, pool) {
  const found = new Set()
  function visit(o) {
    if (!o || found.has(o)) return
    found.add(o)
    for (const child of references(o, pool)) visit(child)
  }
  visit(item)
  return [...found]
}

export const operators = { gt:'大于', gte:'大于等于', lt:'小于', lte:'小于等于', eq:'等于' }
export function compare(value, operator, limit) {
  return { gt:value>limit, gte:value>=limit, lt:value<limit, lte:value<=limit, eq:value===limit }[operator]
}
export function inputIssue(tool, value) {
  const empty = value == null || !String(value).trim()
  if (tool.required && empty) return '输入为必填项，请填写测试值'
  if (empty) return ''
  if ((tool.inputType === 'number' || tool.operation === 'double') && !Number.isFinite(Number(value))) return '请输入有效数字'
  if (tool.inputType === 'string' && typeof value !== 'string') return '输入需要是文本'
  return ''
}
export function matchTrigger(skill, value) {
  const words = (skill.trigger || '').split(/[,，;；\n]/).map(s=>s.trim().toLowerCase()).filter(Boolean)
  return !words.length || words.some(word => String(value).toLowerCase().includes(word))
}

export function describe(item, pool) {
  const reason = objectIssue(item)
  if (reason) return item.name + '还需要配置。' + reason + '。'
  const links = references(item,pool).map(o => o.name)
  const info = {
    assistant: '已填写人格。',
    skill: '技能指令共 ' + item.text?.length + ' 字。',
    flow: operators[item.operator] + ' ' + item.limit + ' 时「' + item.yes + '」，否则「' + item.no + '」。',
    tool: '从 ' + item.inputKey + ' 读取输入，结果写入 ' + item.key + '。',
    plugin: '入口「' + item.text + '」挂载到' + item.mount + '，传入 ' + item.key + '。',
  }
  return info[item.kind] + (links.length ? '已关联' + links.join('、') + '。' : '')
}
