import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildScenario } from '../src/views/developmentTwo/scenarioBuilder.mjs'
import { planResources, planSample } from '../src/views/developmentTwo/scenarioReuse.mjs'
import { changePlan, planObjects, updatedSample, updateSelections } from '../src/views/developmentTwo/planChanges.mjs'
import { fromText } from '../src/views/developmentTwo/proposals.mjs'
import { objectIssue, references } from '../src/views/developmentTwo/objects.mjs'
import { documentFor, parseProject } from '../src/views/developmentTwo/projectFile.mjs'
import { debugContext, execute, initialInput } from '../src/views/developmentTwo/debug.mjs'
import { runConversation } from '../src/views/developmentTwo/conversationRun.mjs'

const purchase = '做一个采购审批助理，核对采购申请，金额超过 5000 元转主管审批，否则直接通过，并提供采购工作台。'
const repair = '开发一个设备报修助理，先检查故障描述，再按优先级派单，优先级大于 2 时紧急派单，否则排队处理。'
const review = '我想做一个合同审查助理，检查必填条款和风险项，在会话侧栏展示审查结果。'

const catalog = [
  {id:'dependency',kind:'skill',name:'插件依赖检查',available:true},
  {id:'read',kind:'tool',name:'读取文本文件',available:true},
  {id:'flow1',kind:'flow',name:'知识入库流程',available:true},
  {id:'other',kind:'tool',name:'创建文件',available:true},
]
test('优先复用多种资源，导出只保存标识，未命中的操作保留为项目技能',()=>{
  const plan=buildScenario('做一个入库助理，读取文本文件，检查插件依赖，使用工作流「知识入库流程」，生成入库报告。',catalog)
  const [assistant]=plan.items
  assert.deepEqual(plan.items.map(o=>o.name),['入库助理','生成入库报告'])
  assert.deepEqual(assistant.skillIds,[plan.items[1].id])
  assert.equal(assistant.toolIds.length+assistant.flowIds.length,0)
  assert.deepEqual(new Set(assistant.resourceIds),new Set(['dependency','flow1']))
  assert.deepEqual(assistant.plannedToolIds,['read'])
  const file=documentFor({project:{name:plan.name,description:plan.description,template:'blank'},pool:{value:plan.items},links:{}})
  const {items}=parseProject(JSON.stringify(file))
  assert.deepEqual(items,plan.items)
  const lookup=()=>catalog
  const rows=planResources(plan,assistant,lookup)
  assert.equal(rows.length,3)
  assert.ok(rows.every(o=>o.available))
  const request=planSample(plan.sample,rows)
  const result=runConversation({assistant, pool:items, graph:{}, request, lookup})
  assert.equal(result.cases.length,4)
  assert.equal(result.cases.filter(c=>c.steps.at(-1).library).length,3)
  assert.ok(result.pass)
})

test('工具改为复用、更换和恢复会同步直接引用、间接引用、联调范围及试跑消息',()=>{
  const plan=buildScenario(purchase,[])
  const pool=plan.items
  const assistant=pool[0]
  plan.assistantId=assistant.id
  const tool=pool.find(o=>o.kind==='tool')
  const callers=pool.filter(o=>o.toolId===tool.id)
  assert.equal(callers.length,2)
  const tools=catalog.filter(r=>r.kind==='tool').map(r=>({...r,switchField:'disabledBuiltinToolIds'}))
  const lookup=()=>tools.filter(t=>!assistant.disabledBuiltinToolIds.includes(t.id))
  const rows=()=>planResources(plan,assistant,lookup)
  const key='joint:'+assistant.id
  const forms={[key]:{selection:['project:tool:'+tool.id]},'joint:other':{selection:['project:tool:'+tool.id]}}
  function replace(from,resourceId){
    const to=changePlan({pool,plan,catalog:tools,resources:rows()},
      {library:from.library,key:from.library?from.key:from.id,resourceId})
    updateSelections(forms,pool,assistant.id,from,to)
  }
  replace(tool,'read')
  assert.deepEqual(assistant.toolIds,[])
  assert.deepEqual(forms[key].selection,['library:tool:read'])
  assert.ok(!planObjects(pool,rows(),assistant).includes(tool))
  assert.ok(callers.every(o=>!o.toolId && o.libraryToolId==='read'))
  replace(rows()[0],'other')
  assert.ok(callers.every(o=>!o.toolId && o.libraryToolId==='other'))
  assert.deepEqual(assistant.disabledBuiltinToolIds,['read'])
  assert.deepEqual(assistant.plannedToolIds,['other'])
  const request=planSample(updatedSample(plan,pool,assistant),rows())
  assert.doesNotMatch(request,/读取文本文件|提取采购金额/)
  const run=runConversation({assistant,pool,graph:{},request,lookup})
  assert.equal(run.cases.length,1)
  assert.equal(run.cases[0].actual,'转主管审批')
  assert.equal(run.cases[0].steps.filter(s=>s.library).length,1)
  replace(rows()[0])
  assert.deepEqual(assistant.toolIds,[tool.id])
  assert.deepEqual(assistant.plannedToolIds,[])
  assert.deepEqual(forms[key].selection,forms['joint:other'].selection)
  assert.ok(callers.every(o=>o.toolId===tool.id && !o.libraryToolId))
  assert.deepEqual(planObjects(pool,rows(),assistant),pool)
})

test('生成时匹配共用工具后改为自研，原有技能与流程改用同一个新工具',()=>{
  const tools=[{kind:'tool',name:'提取采购金额',id:'amount',available:true,switchField:'disabledBuiltinToolIds'}]
  const plan=buildScenario(purchase,tools)
  const pool=plan.items
  const assistant=pool[0]
  plan.assistantId=assistant.id
  const resources=planResources(plan,assistant,()=>tools)
  const context={plan,pool,catalog:tools,resources}
  const action={library:true,key:resources[0].key,name:'自研金额提取'}
  const snapshot=structuredClone(context)
  assert.throws(()=>changePlan(context,{...action,resourceId:'amount'}),/不可用/)
  assert.throws(()=>changePlan(context,{...action,name:assistant.name}),/未使用/)
  assert.deepEqual(context,snapshot)
  const tool=changePlan(context,action)
  assert.equal(pool.filter(o=>o.toolId===tool.id).length,2)
  assert.equal(pool.some(o=>o.libraryToolId),false)
  assert.deepEqual(assistant.disabledBuiltinToolIds,['amount'])
})

test('未授权、依赖不满足和同名冲突不复用，缺少的具名对象按类型创建',()=>{
  const resources = [...catalog,{...catalog[0],id:'same-name'}].map(o=>
    o.kind==='flow'?{...o,available:false}:o.kind==='tool'?{...o,reason:'缺少依赖'}:o)
  const plan=buildScenario('做一个入库助理，使用工具「读取文本文件」、技能「插件依赖检查」、工作流「知识入库流程」。',resources)
  assert.deepEqual(plan.reused,[])
  assert.deepEqual(plan.items.map(o=>o.kind),['assistant','tool','skill','flow'])
  assert.match(plan.notes.join(''),/多个可用候选/)
  assert.ok(plan.items.every(o=>!objectIssue(o)))
  const denied=buildScenario('做一个入库助理，不要读取文本文件，不需要工作流。',catalog)
  assert.deepEqual(denied.reused,[])
})

test('按对象名命中已有技能，原配置无从核对数值条件时保留项目工作流',()=>{
  const plan = buildScenario(purchase,[
    {id:'check',kind:'skill',name:'采购申请核对',available:true},
    {id:'procure',kind:'flow',name:'采购审批流程',available:true},
  ])
  assert.deepEqual(plan.reused.map(r=>r.id),['check'])
  assert.equal(plan.items.some(o=>o.kind==='skill'),false)
  assert.equal(plan.items.find(o=>o.kind==='flow').limit,5000)
  assert.match(plan.notes.join(''),/同名工作流/)
})

test('运行时重新核对引用，移除、关闭、撤权后不沿用过期名称或试跑样例',()=>{
  const plan=buildScenario('创建检查助理，读取文本文件，检查插件依赖，使用知识入库流程。',catalog)
  const [assistant]=plan.items
  assistant.disabledBuiltinToolIds=['read']
  assistant.resourceIds=['flow1']
  const rows=planResources(plan,assistant,()=>[catalog[3]])
  assert.equal(rows.length,2)
  assert.ok(rows.every(row=>!row.available))
  assert.doesNotMatch(JSON.stringify(rows),/读取文本文件|检查插件依赖|知识入库流程/)
  assert.equal(planSample('',rows),'')
})

// 让所有断言都跑在导出再导入的项目上，以免引用只在内存对象里成立。
function generate(request) {
  const plan = buildScenario(request)
  const project = { name:plan.name, description:plan.description, template:'blank' }
  const file = documentFor({ project, pool:{ value:plan.items }, links:{} })
  const { items } = parseProject(JSON.stringify(file))
  assert.deepEqual(items, plan.items)
  const all = kind => items.filter(item => item.kind === kind)
  const [assistant] = all('assistant')
  const direct = references(assistant, items)
  for (const item of items) {
    assert.equal(objectIssue(item), '')
    if (item.kind === 'plugin') assert.equal(item.assistantId, assistant.id)
    else if (item !== assistant) assert.ok(direct.includes(item))
    const single = debugContext('unit', item, '', items, false, {})
    assert.ok(execute(single, initialInput(single)).cases[0].pass, item.name)
  }
  const run = message => runConversation({ assistant, pool:items, graph:{}, process:false, request:message })
  const sample = run(plan.sample)
  assert.ok(sample.pass, plan.sample + ' → ' + sample.answer)
  return { ...plan, items, all, assistant, run, cases:sample.cases }
}

test('采购审批创建五类对象，保留数值和临界条件，修改工作流后可直接重试', () => {
  const { name, all, run, sample, cases, summary, items, assistant } = generate(purchase)
  assert.equal(name, '采购审批')
  assert.match(sample, /6000 元/)
  for (const item of items) assert.ok(summary.includes(item.name))
  assert.match(assistant.text, /以工作流的当前配置为准/)
  assert.doesNotMatch(all('skill')[0].text, /5000|主管审批|直接通过/)
  assert.deepEqual(cases[0].steps.map(step => step.kind), ['assistant', 'skill', 'tool', 'flow'])
  const [tool] = all('tool')
  const [flow] = all('flow')
  assert.equal(all('plugin')[0].name, '采购工作台')
  assert.equal(all('skill')[0].toolId, tool.id)
  assert.equal(flow.toolId, tool.id)
  assert.equal(flow.limit, 5000)
  assert.equal(cases[0].actual, '转主管审批')
  const boundary = run('审批采购申请，金额 5000 元').cases[0]
  assert.equal(boundary.steps[2].value, 5000)
  assert.equal(boundary.actual, '直接通过')
  assert.equal(run('采购申请 P-53，金额 6,000 元').cases[0].actual,'转主管审批')
  assert.equal(run('采购申请 P-25，金额 0.3 万元').cases[0].actual,'直接通过')
  assert.equal(fromText(flow,'把采购审批流程的金额阈值改为 1 万元',objectIssue).next,10000)
  flow.limit = 10000
  assert.equal(run(sample).cases[0].actual, '直接通过')
  assert.equal(generate(purchase).cases[0].actual, '转主管审批')
})

test('超过一个判断条件时在方案中提示剩余配置', () => {
  const result = generate('报销审批助理，金额超过 5000 元交主管，超过 10000 元交总监，否则通过')
  assert.match(result.notes.join(''), /第一个数值条件/)
  assert.equal(result.all('flow')[0].limit, 5000)
})

test('报修助理关联两组技能、工具、工作流，同一条消息可分别进入两条路径', () => {
  const { name, all, run, cases, notes } = generate(repair)
  assert.equal(name, '设备报修')
  assert.equal(all('plugin').length, 0)
  for (const kind of ['skill','tool','flow']) assert.equal(all(kind).length, 2)
  assert.deepEqual(cases.map(c => c.actual), ['描述长度达标', '紧急派单'])
  assert.deepEqual(run('按优先级 2 派单').cases.map(c => c.actual), ['排队处理'])
  assert.deepEqual(run('故障').cases.map(c => c.actual), ['补充故障描述'])
  assert.match(notes.join(''), /消息长度/)
})

test('合同审查以技能为主，两项均触发，会话侧栏绑定助理供预览', () => {
  const { name, all, cases } = generate(review)
  assert.equal(name, '合同审查')
  assert.deepEqual(cases.map(c => c.title), ['条款核对', '风险识别'])
  assert.equal(all('tool').length + all('flow').length, 0)
  assert.equal(all('plugin')[0].mount, '会话侧栏')
})

test('库存预警识别自定义名称、单位、否定要求和低库存分支', () => {
  const result = generate('项目名为「备件库」，当库存低于 30 件时通知采购，否则继续观察，不需要工作台，在资源详情查看。')
  assert.equal(result.name, '备件库')
  assert.deepEqual(result.all('plugin').map(item => item.type), ['资源扩展'])
  assert.equal(result.all('plugin')[0].mount, '资源详情')
  assert.equal(result.cases[0].actual, '通知采购')
  assert.equal(result.run('库存 30 件').cases[0].actual, '继续观察')
})

test('识别等号、复合比较和金额单位，保持数值精度', () => {
  for (const [condition, operator, limit] of [
    ['至少1.5万', 'gte', 15000], ['不超过5,000', 'lte', 5000], ['＝７０', 'eq', 70],
    ['>= 20.5', 'gte', 20.5], ['≤ 10', 'lte', 10],
  ]) {
    const result = generate('差旅报销助理，金额' + condition + '元时提交复核，否则暂缓')
    const [flow] = result.all('flow')
    assert.deepEqual([flow.operator, flow.limit], [operator, limit])
    assert.equal(result.cases[0].actual, '提交复核')
  }
})

test('保留请假主题、后置的比较词和自定义描述长度条件', () => {
  const leave = generate('做一个请假审批助手，3 天以上提交主管审批，否则自动通过。')
  assert.equal(leave.name, '请假审批')
  assert.equal(leave.run('请假天数 3 天').cases[0].actual, '提交主管审批')
  assert.equal(leave.run('请假天数 2 天').cases[0].actual, '自动通过')
  const ticket = generate('工单审核助理，工单描述不低于15字时允许派单，否则退回补录。')
  assert.equal(ticket.all('flow').length, 1)
  assert.equal(ticket.cases[0].actual, '允许派单')
  assert.equal(ticket.run('工单描述很短').cases[0].actual, '退回补录')
})

test('自定义场景按用户给出的操作拆解，区分各类插件并标明模拟限制', () => {
  const { all, notes, name } = generate('帮我做一个种子库借阅助理，查询借阅状态，再生成归还提醒，提供工作台、资源扩展、会话扩展和连接器。')
  assert.equal(name, '种子库借阅')
  assert.deepEqual(all('skill').map(skill => skill.name), ['查询借阅状态', '生成归还提醒'])
  assert.deepEqual(all('plugin').map(plugin => plugin.type), ['工作台','资源扩展','会话扩展','连接器'])
  assert.match(notes.join(''), /接口待接入/)
  const simple = generate('做一个咖啡豆风味介绍助理，不要工具和工作流，取消工作台。')
  assert.equal(simple.items.length, 2)
  assert.match(simple.sample, /咖啡豆/)
})

test('短文本、含产品编号的自定义场景、超长标题和多行描述均可导入并联调', () => {
  for (const input of ['茶', '？', '🌲'.repeat(750), '8 号库房\n库存不足 10 件时通知值班员', '💡检查' + '甲'.repeat(1496)]) {
    const { name, description, assistant } = generate(input)
    assert.ok(name.length && name.length <= 24)
    assert.ok(description.length <= 240)
    assert.ok(assistant.text.includes(input))
  }
})
