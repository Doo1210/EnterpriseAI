import { debugContext, execute } from './debug.mjs'
import { candidates, capabilityKey } from './debugPlan.mjs'
import { examples, hash } from './project.mjs'
import { normalizeNumbers } from './numbers.mjs'
import { planSample } from './scenarioReuse.mjs'

// 对话只从被调试的助理出发。送审的工作台是另一个入口，不会凭空混入对话。
function stampFor({ assistant, process, graph }, options) {
  return hash([assistant, process && [graph.skill.id, graph.tool.id, graph.flow.id],
    options.map(o => o.library ? [capabilityKey(o), o.name, o.available, o.reason] : o)])
}
export function conversationStamp(settings) {
  const { assistant, pool, lookup } = settings
  return assistant ? stampFor(settings, candidates(assistant,pool,lookup)) : ''
}

const numeric = item => item?.inputType === 'number' || item?.operation === 'double'
const triggerWords = item => (item.trigger || '').split(/[,，;；\n]/).map(s=>s.trim()).filter(Boolean)
const includes = (text, word) => word && text.toLowerCase().includes(word.toLowerCase())

export function conversationExamples({ assistant, pool, process, lookup }) {
  if (!assistant) return []
  const options = candidates(assistant,pool,lookup)
  const skills = options.filter(o=>o.kind==='skill' && !o.library)
  const prompts = new Set()
  if (process && options.some(o=>!o.library && o.kind==='flow')) {
    return ['工艺卡 A 实测 10.28 mm，请送审','工艺卡 B 实测 10.12 mm，请送审','工艺卡 D 缺少实测值，请送审']
  }
  // 生成项目选中的工具保留为试跑提示。仍按当前候选集检查权限和开关，不给助理额外授权。
  if (assistant.plannedToolIds?.length) {
    const planned = options.filter(o=>o.library && (o.kind!=='tool' || assistant.plannedToolIds.includes(o.id)))
    const sample = planSample('',planned)
    if (sample) prompts.add(sample)
  }
  for (const skill of skills) {
    const tool = pool.find(o=>o.id===skill.toolId)
    const triggers = triggerWords(skill)
    let prompt = skill.example?.trim()
    if (!prompt || (triggers.length && !triggers.some(word=>includes(prompt,word)))) prompt = '请使用'+skill.name
    if (numeric(tool) && !/\d/.test(prompt)) {
      if (tool.inputKey==='priority' && triggerWords(skill).includes('停机')) prompt = '设备停机，请按优先级 2 派单'
      else prompt += '，'+tool.inputKey+' = '+(tool.example || '2')
    }
    prompts.add(prompt)
  }
  if (skills.some(o=>triggerWords(o).includes('故障')) && skills.some(o=>triggerWords(o).includes('停机'))) {
    prompts.add('机床故障停机，请检查描述并按优先级 2 派单')
  }
  for (const o of options) {
    if (prompts.size >= 3) break
    if (o.library) {
      if (o.available && o.kind!=='tool') prompts.add('请检查资源库中的'+o.name)
    } else if (o.kind!=='skill') {
      const tool = o.kind==='tool' ? o : pool.find(t=>t.id===o.toolId)
      prompts.add('请运行'+o.name+'，'+(tool?.example || (!tool || numeric(tool) ? '12' : '机床故障需要报修')))
    }
  }
  return [...prompts].slice(0,3)
}

// 仅在显式提到资源名时检查资源库引用。技能触发词决定首选路径，共用同一工具
// 的工作流可接续判断。不同工具的技能分开执行，避免一路的输入或失败污染另一路。
function routeFor({ options, process, graph }, request) {
  const reasons = new Set()
  const selected = new Set()
  const local = options.filter(o=>!o.library)
  const explicit = options.filter(o=>includes(request,o.name) && (!options.some(p=>p.library!==o.library && p.name===o.name)
    || !!o.library===/资源库/.test(request)))
  for (const item of explicit) {
    selected.add(item)
    reasons.add('指定「'+item.name+'」')
  }
  const inferred = []
  const text = explicit.reduce((str,o)=>str.replaceAll(o.name,''),request)
  for (const item of local.filter(o=>o.kind==='skill' && !selected.has(o))) {
    const triggers = triggerWords(item)
    const trigger = triggers.find(word=>includes(text,word))
    const sample = !triggers.length && item.example?.trim() && request.startsWith(item.example.trim())
    if (!trigger && !sample) continue
    selected.add(item)
    reasons.add(trigger ? '「'+trigger+'」匹配'+item.name : '匹配'+item.name+'的示例')
  }
  if (process && (selected.has(graph.skill) || /工艺卡|送审|实测|校核/.test(text))) {
    const flow = local.find(o=>o.kind==='flow' && selected.has(o)) ||
      local.find(o=>o.id===graph.flow.id) || local.find(o=>o.kind==='flow')
    if (flow) {
      selected.add(flow)
      inferred.push(flow)
    }
  }
  // 未点名对象时，也接受开发人员直接给出的字段赋值。相同参数名不做任意选择。
  if (!process && !selected.size) {
    const byInput = local.filter(o=>(o.kind==='tool' || (o.kind==='flow' && !o.toolId)) &&
      /^[a-zA-Z_]\w*$/.test(o.inputKey) && new RegExp('\\b'+o.inputKey+'\\s*[=:：]','i').test(request))
    if (byInput.length===1) {
      selected.add(byInput[0])
      reasons.add('输入字段「'+byInput[0].inputKey+'」匹配'+byInput[0].name)
    }
  }
  const skills = [...selected].filter(o=>o.kind==='skill' && !o.library)
  const paired = (s,f) => (s.toolId && s.toolId===f.toolId) || (s.libraryToolId && s.libraryToolId===f.libraryToolId)
  if (!process) {
    for (const flow of local.filter(o=>o.kind==='flow' && !selected.has(o))) {
      if (!skills.some(s=>paired(s,flow))) continue
      selected.add(flow)
      inferred.push(flow)
    }
  }
  const routes = [...selected].filter(o=>o.kind==='flow' && !o.library).map(flow=>{
    const matching = skills.filter(s=>process || paired(s,flow))
    // 送审入口还会检查必填项。若规范已从助理移除，交给执行器定位缺失的引用。
    if (process && !matching.length) matching.push(graph.skill)
    return [...matching,flow]
  })
  for (const item of selected) {
    if (routes.some(nodes=>nodes.includes(item))) continue
    if (item.kind==='tool' && item.library && [...selected].some(o=>o.libraryToolId===item.id)) continue
    if (item.kind==='tool' && !item.library && [...selected].some(o=>!o.library &&
      (o.toolId===item.id || (process && o.kind==='flow' && item.id===graph.tool.id)))) continue
    routes.push([item])
  }
  const explanation = [...reasons].join('，') + (reasons.size?'。':'') +
    (inferred.length ? (process?'按送审配置选择':'按关联工具选择') + inferred.map(o=>o.name).join('、')+'。' : '')
  return { routes, explanation }
}

// 数字先按字段取值。追问补充放在新的一行，从后向前读取，避免把设备编号当作优先级。
const decimal = /[+-]?(?:\d+(?:\.\d+)?|\.\d+)/
function readNumber(line, labels) {
  const field = labels.filter(k=>k && /^[\w\u4e00-\u9fff]+$/.test(k)).join('|')
  if (!field) return
  const re = new RegExp('(?:'+field+')(?:值)?\\s*(?:是|为|设为|等于|[=:])?\\s*('+decimal.source+')','ig')
  return [...line.matchAll(re)].at(-1)?.[1]
}

const inputLabels = {
  priority:['优先级','紧急程度'], amount:['金额','费用','预算'], stock:['库存','余量','存量'],
  temperature:['温度'], days:['天数','时长'], score:['评分','分数','得分'], quantity:['数量','件数'],
}
function inputFor(request, item, process) {
  const text = normalizeNumbers(request)
  const target = process ? readNumber(text,['目标','targetMm']) || '10' : undefined
  const labels = process ? ['实测','actualMm'] : [item.inputKey,'输入','数值',...(Object.hasOwn(inputLabels,item.inputKey)?inputLabels[item.inputKey]:[])]
  for (const line of text.split('\n').reverse()) {
    const number = readNumber(line,labels)
    if (number) return { value:number, target }
    if (process && /缺少|缺失|未填|没有|未提供/.test(line)) return { missing:true, target }
    const values = line.match(/[+-]?(?:\d+(?:\.\d+)?|\.\d+)/g)
    if (values?.length===1 && !/目标|targetMm|编号|\d\s*号|[A-Za-z]-\d|(?:设备|机床|工单|#)\s*\d/i.test(line)) {
      return { value:values[0], target }
    }
  }
  if (process) {
    const id = text.match(/工艺卡\s*([a-d])\b/i)?.[1].toUpperCase()
    const card = examples.find(o=>o.id===id)
    if (card) return { value:card.value?.toString(), missing:card.value===null, target }
  }
  return { target }
}

function textInput(request, tool) {
  if (/^[a-zA-Z_]\w*$/.test(tool.inputKey)) {
    const named = request.match(new RegExp('\\b'+tool.inputKey+'\\s*[=:：]\\s*([\\s\\S]*)','i'))
    if (named) return named[1]
  }
  const parts = request.split(tool.name)
  if (parts.length===2 && /^[，,：:=]/.test(parts[1].trim())) return parts[1].trim().slice(1).trim()
  return request
}

function runRoute(context, nodes, request) {
  const { process, graph, options } = context
  const end = nodes.at(-1)
  const toolId = process && end.kind==='flow' && !end.library ? graph.tool.id : end.toolId
  const tool = end.kind==='tool' ? end : options.find(o=>!o.library && o.kind==='tool' && o.id===toolId)
  const input = !end.library && (numeric(tool) || (!toolId && end.kind==='flow')) ? tool || end : null
  const { value, target, missing } = input ? inputFor(request,input,process) : {}
  const raw = tool && !tool.library ? textInput(request,tool) : request
  const form = { value:input ? value || '' : raw, target, expected:'', selection:nodes.map(capabilityKey) }
  const result = execute(context, form).cases[0]
  result.routeKey = capabilityKey(end)
  result.title = end.name
  for (const step of result.steps) {
    if (step.kind==='assistant' || step.kind==='skill') step.input=request
    if (step.error || step.library) continue
    if (step.kind==='assistant') step.result='选择'+nodes.map(o=>o.name).join('、')
    if (step.kind==='skill') {
      const text = nodes.find(o=>o.id===step.id).text
      step.result='加载指令「'+text+'」'
    }
  }
  const last = result.steps.at(-1)
  if (process && last.error && last.section==='skills') {
    last.result='请在助理中添加「'+graph.skill.name+'」，送审前需要核对必填项。'
    result.reason=last.result
  }
  if (input && !value && last.id===input.id && (!last.error || /输入为必填项|判断条件需要数值/.test(last.result))) {
    // 缺少必填参数时停在询问处，不把没有发出的工具请求记为调用。
    result.steps.pop()
    const stop = result.steps.at(-1)
    const supplement = process ? '实测值（单位 mm）' : input.inputKey==='priority' ? '优先级数值，例如 2' :
      input.inputKey==='amount' ? '金额，例如 6000 元' : '数值参数 '+input.inputKey
    const remediate = missing && stop.kind==='skill'
    const reason = remediate ? '缺少实测值，退回补录' : '请补充'+supplement+'。'
    stop.result=reason
    stop.error=!remediate
    return { ...result, needsValue:true, actual:remediate?'退回补录':'', reason:remediate?'':reason, pass:remediate }
  }
  return result
}

function summarize(c, process) {
  const step = c.steps.at(-1)
  if (!c.pass) return c.needsValue ? c.reason : '「'+c.title+'」未完成。'+c.reason
  if (step.library) return '「'+step.name+'」'+step.result+'。'
  if (step.kind==='skill') return c.needsValue ? '缺少实测值，已退回补录。请补充实测值（单位 mm）。' : '已加载「'+step.name+'」的指令。'
  if (step.kind==='tool') return '「'+step.name+'」返回 '+step.result+'。'
  const tool = c.steps.find(s=>s.kind==='tool' && !s.library)
  if (process && tool) return '实测值与目标值相差 '+tool.value+' mm，按当前规则应'+c.actual+'。'
  return '「'+c.title+'」的判断结果为「'+c.actual+'」。'
}

export function runConversation(settings) {
  const { assistant, pool, request, process, graph, lookup } = settings
  // 复用单独调试的授权、参数校验与联调执行逻辑，排除工作台和四张送审回归卡。
  const context = debugContext('joint',assistant,assistant.id,pool,false,graph,lookup)
  context.process = process
  const stamp = stampFor(settings,context.options)
  const time = Date.now()
  const { routes, explanation } = routeFor(context,request)
  if (!routes.length) {
    const sample = conversationExamples(settings)[0]
    const answer = sample ? '没有匹配这条消息的能力。可以试试「'+sample+'」。' : '请先给助理添加技能、工作流或开启项目工具。'
    return { answer, explanation:'没有匹配到触发词或能力名称。', cases:[], pass:false, unmatched:true, stamp, time }
  }
  const cases = routes.map(nodes=>runRoute(context,nodes,request))
  const answer = cases.map(c=>summarize(c,process)).join('\n')
  return { answer, explanation, cases, stamp, time, pass:cases.every(c=>c.pass), needsValue:cases.some(c=>c.needsValue) }
}
