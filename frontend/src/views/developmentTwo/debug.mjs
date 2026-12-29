import { clone, hash, types, examples, issue, testSuite, sections } from './project.mjs'
import { compare, dependencies, locations, inputIssue, matchTrigger, objectIssue, operators, transform } from './objects.mjs'

import { candidates, capabilityKey, locationFor, planFor } from './debugPlan.mjs'

const sequence = ['plugin','assistant','skill','tool','flow']
export const unitLabels = { assistant:'上下文检查', skill:'触发测试', tool:'工具单测', flow:'分支试跑', plugin:'挂载测试' }

export function newDebugger() {
  return { visible:false, mode:'unit', custom:false, entry:'', forms:{}, reports:{}, history:[], sequence:0 }
}

// 单测只读取当前对象，联调固定入口，不因点击调用链上的配置而换掉测试目标。
export function debugContext(mode, active, entry, pool, process, graph, lookup, custom=false) {
  const single = mode === 'unit'
  const root = single ? active : process ? graph.plugin : pool.find(o => o.id === entry) || active
  if (!root) return null
  const suite = !single && process && !custom
  const nodes = single ? [root] : (process ? Object.values(graph) : dependencies(root,pool))
    .sort((a,b) => sequence.indexOf(a.kind) - sequence.indexOf(b.kind))
  const assistant = nodes.find(o=>o.kind==='assistant')
  const options = assistant && !suite ? candidates(assistant,pool,lookup) : []
  const key = (process && !single && custom ? 'custom' : mode)+':'+root.id
  return { single, process, suite, root, nodes, graph, key, assistant, options, pool }
}

export function inferEntry(active, pool, previous) {
  if (!active) return ''
  const candidates = pool.map(o => ({ o, chain:dependencies(o,pool) }))
    .filter(row => row.chain.includes(active)).sort((a,b) => b.chain.length - a.chain.length)
  return candidates.find(row => row.o.id === previous && row.chain.length>1)?.o.id || candidates[0]?.o.id || active.id
}

export function initialInput({ root, single, process, nodes }) {
  if (!single) {
    const tool = nodes.find(o => o.kind==='tool')
    const skill = nodes.find(o => o.kind==='skill')
    const prompt = skill?.example || '机床故障需要报修'
    const numeric = tool?.operation==='double' || tool?.inputType==='number' || nodes.some(o=>o.kind==='flow')
    return { value:process?'10.28':tool?.example || (tool?.operation==='length' || !numeric ? prompt : '12'),
      expected:'', selection:null, inputs:{}, expectations:{} }
  }
  const sample = {
    assistant:process ? '请检查工艺卡 A 并送审' : '请介绍你的职责和能处理的任务',
    skill:'请核对必填信息', tool:process?'10.28':'12',
    flow:process?'0.28':'12', plugin:process ? locations[root.type]?.preset[1] : locations[root.type]?.sample,
  }
  return { value:root.example || sample[root.kind], expected:'', target:'10.00' }
}
export function signature(context, form) {
  const plan = planFor(context,form)
  // 未参与的草稿内容变化不影响本轮，权限、引用和选中对象变化需重新执行。
  const used = plan ? [plan.included,plan.routes.map(r=>r.missing),plan.removed] : context.nodes
  const inventory = context.single ? context.options.map(o=>[capabilityKey(o),o.name,o.available]) : []
  return hash([used, inventory, context.suite ? null : form])
}
const record = (item, input, result, extra={}) => ({
  id:item.id, name:item.name, kind:item.kind, input:String(input ?? ''), result:String(result ?? ''), ...extra,
})
function failure(item, text, input, section='') {
  return record(item, input, text, { error:true, section })
}
function conclude(steps, expected='', output) {
  const last = steps.at(-1)
  const actual = output ?? last?.value ?? last?.result ?? ''
  const match = !expected.trim() || String(actual).trim() === expected.trim()
  return { steps, expected, actual:String(actual), pass:!last?.error && match,
    reason:last?.error ? last.result : !match ? '期望「'+expected+'」，实际「'+actual+'」' : '' }
}

function sectionFor(o) {
  if (o.kind==='assistant') return 'instructions'
  if (o.kind==='flow') {
    if ('inputKey' in o && !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(o.inputKey)) return 'start'
    if ('yes' in o && (!o.yes.trim() || !o.no.trim())) return 'result'
    return 'condition'
  }
  return ''
}

function singleRun(context, form) {
  const { root:o, process } = context
  const { value, expected } = form
  const failed = text => conclude([failure(o,text,value,sectionFor(o))])
  const problem = process ? issue(o) : objectIssue(o)
  if (problem) return failed(problem)
  if (!value.trim() && o.kind !== 'tool') return failed('请填写测试输入')
  const done = (result, actual, input=value) => conclude([record(o,input,result,{value:actual})], expected)
  switch(o.kind) {
    case 'assistant': {
      const resources = ['skill','tool','flow'].map(kind=>types[kind]+' '+o[kind+'Ids'].length).join('、')
      const unavailable = context.options.find(item=>item.library && !item.available && item.kind!=='tool')
      if (unavailable) return conclude([failure(o,unavailable.name+' · '+(unavailable.reason || '资源不可用'),value,sections[unavailable.kind])])
      const disabled = o.disabledBuiltinToolIds.length + o.disabledExtensionToolIds.length + o.disabledCapabilityIds.length
      const toolState = disabled ? ' · 已关闭 '+disabled+' 项工具或连接器' : ''
      return done('项目能力　'+resources+'\n资源库引用　'+o.resourceIds.length+' 项'+toolState+'\n人格预览　'+o.text.slice(0,240)+(o.text.length>240?'…':''), '配置已加载')
    }
    case 'skill': {
      const hit = matchTrigger(o,value)
      if (!hit && !expected.trim()) return failed('未命中触发词，请调整请求或触发词。可将期望输出设为「未命中」测试反例。')
      return done(hit ? (o.trigger.trim()?'命中触发条件':'手动调用')+' · '+o.text.slice(0,150) : '没有匹配的触发词', hit ? '命中' : '未命中')
    }
    case 'tool': {
      const err = inputIssue(o,value)
      if (err) return failed(err)
      if (process && (!form.target.trim() || !Number.isFinite(Number(form.target)))) return failed('请填写有效的目标值')
      const result = process ? Math.round(Math.abs(Number(value) - Number(form.target))*100)/100 :
        transform(o, o.inputType === 'number' && value.trim() ? Number(value) : value)
      if (typeof result === 'number' && !Number.isFinite(result)) return failed('计算结果超出范围')
      return done(o.key+' = '+result, result, process?'目标值 '+form.target+' mm · 实测值 '+value+' mm':o.inputKey+' = '+value)
    }
    case 'flow': {
      if (!Number.isFinite(Number(value))) return failed('分支判断需要数字')
      const yes = compare(Number(value),process?'gt':o.operator,o.limit)
      const result = process ? (yes?'人工复核':'提交审批') : (yes?o.yes:o.no)
      return done((process?'偏差值':o.toolId?'模拟工具输出':o.inputKey)+' '+value+' · '+(yes?'满足':'不满足')+'「'+(process?'大于':operators[o.operator])+o.limit+'」 → '+result,result)
    }
    case 'plugin': {
      const [place,,required] = locations[o.type].preset
      if (process && required !== o.key) return failed('当前入口要求传入 '+required)
      const scope = { 工作台:'仅绑定对象的 Agent', 会话扩展:'运行侧 Host', 资源扩展:'Host 或所引用的资源', 连接器:'助理预设' }
      return done((o.mount || place)+' · '+o.text+'\n'+o.key+' = '+value+' · '+scope[o.type],o.key+' = '+value)
    }
  }
}

function linkedRun(context, form, route, expected, removed) {
  const { root, process, assistant } = context
  const nodes = route?.nodes || context.nodes
  const { value } = form
  const steps = []
  const results = new Map()
  const fail = (o,text,section,input=value) => conclude([...steps, failure(o,text,input,section)])
  for (const o of nodes) {
    if (o.library) {
      const location = locationFor(o,assistant)
      const reason = o.available ? '引用可用，未执行外部调用' : o.reason || '资源不可用，请检查授权或启用状态'
      steps.push(record(o,value,reason,{...location,library:true,error:!o.available,value:'引用可用'}))
      if (!o.available) return conclude(steps)
      continue
    }
    const reason = process ? issue(o) : objectIssue(o)
    if (reason) return fail(o,reason,sectionFor(o))
    if (o === root && !assistant && nodes.length < 2) {
      return fail(o,'当前入口未关联其他对象。请先配置引用，或切换到单独调试。')
    }
    if (o.kind==='plugin') {
      if (!value.trim()) return fail(o,'请填写传入字段的测试值')
      steps.push(record(o,o.key+' = '+value, (o.mount || o.type)+' · '+o.text))
    } else if (o.kind==='assistant') {
      if (removed?.length) return fail(o,'本次选择包含已移除或已关闭的能力，请重新选择本次调用。',sections[removed[0].split(':')[1]])
      if (route?.missing.length) return fail(o,'请在助理中开启依赖工具「'+route.missing.join('、')+'」','tools')
      const count = nodes.filter(n=>n.kind!=='plugin' && n.kind!=='assistant').length
      if (!count) return fail(o,'未选中可调用的能力，请选择本次调用，或在助理配置中添加。','skills')
      steps.push(record(o,value,'本条路径使用 '+count+' 项能力'))
    } else if (o.kind==='skill') {
      steps.push(record(o,value,'按引用加载 '+o.text.length+' 字技能指令'))
    } else if (o.kind==='tool') {
      const input = form.inputs?.[capabilityKey(o)]?.trim() || value
      const problem = inputIssue(o,input)
      if (problem) return conclude([...steps,failure(o,problem,input)])
      const target = form.target ?? 10
      const result = process ? Math.round(Math.abs(Number(input)-Number(target))*100)/100 :
        transform(o,o.inputType === 'number' && input.trim() ? Number(input) : input)
      if (typeof result === 'number' && !Number.isFinite(result)) return fail(o,'计算结果超出范围')
      const received = process ? '目标值 '+target+' mm · 实测值 '+input+' mm' : o.inputKey+' = '+input
      if (process && o.id===context.graph.tool.id && o.key!=='deviationMm' && nodes.some(n=>n.kind==='flow' && !n.library)) {
        return fail(o,o.key+' = '+result+'。送审流程要求工具输出 deviationMm','',received)
      }
      results.set(o.id,result)
      steps.push(record(o,received,o.key+' = '+result,{value:result}))
    } else if (o.kind==='flow') {
      const id = process ? context.graph.tool.id : o.toolId
      const tool = nodes.find(t=>!t.library && t.kind==='tool' && t.id===id)
      const received = tool ? tool.name+'.'+tool.key+' = '+results.get(tool.id) :
        (o.libraryToolId?'模拟工具输出 · ':'')+o.inputKey+' = '+value
      if ((process || o.toolId) && !tool) return fail(o,'请重新选择工具','tool')
      if (!process && tool && o.mapping!=='auto' && tool.key!==o.mapping) {
        return fail(o,'字段映射不匹配。工具输出 '+tool.key+'，判断节点读取 '+(o.mapping || '空字段')+'。','condition',received)
      }
      const input = tool ? results.get(tool.id) : value
      if (!String(input).trim() || !Number.isFinite(Number(input))) return fail(o,'判断条件需要数值，请检查输入或工具输出','condition',received)
      const match = compare(Number(input),o.operator,o.limit)
      const branch = process ? (match?'人工复核':'提交审批') : (match ? o.yes : o.no)
      steps.push(record(o,received,
        (match?'满足':'不满足')+'「'+operators[o.operator]+o.limit+'」 → '+branch,{value:branch}))
    }
  }
  // 没有终点工作流时展示所有工具结果，资源库检查不覆盖本地计算值。
  const outputs = steps.filter(step => step.kind==='tool' && !step.library)
  const output = nodes.some(o=>o.kind==='flow') ? undefined : outputs.length>1
    ? outputs.map(o=>o.name+' = '+o.value).join(' · ') : outputs[0]?.value
  return conclude(steps,expected,output)
}

// 工艺卡模板使用已有四张样本和送审判定，映射为同一调试记录格式。
function processCases(graph) {
  const run = testSuite(graph)
  if (run.errors.length) {
    const error = run.errors[0]
    const o = graph[error.kind]
    return [conclude([failure(o,error.text,'配置检查',error.section || sectionFor(o))])]
  }
  return run.cases.map((c,i) => {
    const sample = examples[i]
    const steps = c.steps.map(({key,value}) => {
      const input = { plugin:'cardId = '+sample.id, assistant:sample.title, skill:sample.value==null?'实测值缺失':'实测值 '+sample.value+' mm',
        tool:'目标值 10 mm · 实测值 '+sample.value+' mm', flow:'deviationMm = '+c.d }
      return record(graph[key], input[key], value, { section:key==='flow'?'condition':'' })
    })
    return { title:sample.title, steps, actual:c.end, expected:sample.expected, pass:c.pass,
      reason:c.pass ? '' : '期望「'+sample.expected+'」，实际「'+c.end+'」。'+c.why }
  })
}

export function execute(context, form) {
  const plan = planFor(context,form)
  const cases = context.suite ? processCases(context.graph) : context.single ? [singleRun(context,form)] :
    (plan?.routes || [null]).map(route=>{
      const flow = route?.flow
      const expected = flow?.library ? '' : plan?.flows.length>1 ? form.expectations?.[capabilityKey(flow)] || '' : form.expected
      const result = linkedRun(context,form,route,expected,plan?.removed)
      return { ...result, title:flow?.name, library:flow?.library }
    })
  return { key:context.key, rootId:context.root.id, name:context.root.name, routeNames:plan?.flows.map(o=>o.name), isUnit:context.single, custom:context.process && !context.single && !context.suite,
    stamp:signature(context,form), form:clone(form), cases, hits:cases.filter(c=>c.pass).length,
    pass:cases.every(c=>c.pass), time:Date.now() }
}
