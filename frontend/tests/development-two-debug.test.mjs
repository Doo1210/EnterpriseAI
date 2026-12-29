import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assemble, clone, original, starter } from '../src/views/developmentTwo/project.mjs'
import { blankObject } from '../src/views/developmentTwo/objects.mjs'
import { parseProject } from '../src/views/developmentTwo/projectFile.mjs'
import { debugContext, execute, inferEntry, initialInput, signature } from '../src/views/developmentTwo/debug.mjs'

function setup() {
  const workbench = blankObject('plugin', 'w', '巡检工作台')
  const assistant = blankObject('assistant','a','巡检助理')
  const skill = blankObject('skill','s','巡检规范')
  const tool = blankObject('tool','t','巡检计分')
  const flow = blankObject('flow','f','巡检分派')
  const spare = blankObject('skill','unused','草稿')
  workbench.assistantId = assistant.id
  Object.assign(assistant,{ text:'按巡检规范核对记录', skillIds:['s'], toolIds:['t'], flowIds:['f'] })
  Object.assign(skill, { text:'检查设备编号', trigger:'设备,巡检', toolId:'t' })
  Object.assign(tool, { text:'数值翻倍', inputType:'number', operation:'double', key:'score' })
  Object.assign(flow, { limit:30, toolId:'t', mapping:'score' })
  const pool = [workbench,assistant,skill,tool,flow,spare]
  return { pool, workbench, assistant, skill, tool, flow, spare,
    unit: o => debugContext('unit',o,'',pool,false,{}),
    joint: () => debugContext('joint',flow,workbench.id,pool,false,{}) }
}
const run = (context,value,expected='') => execute(context,{value,expected}).cases[0]

test('单独调试隔离上游，五对象联调复用同一工具输出，跳过其他草稿', () => {
  const { pool, workbench, flow, spare, unit, joint } = setup()
  assert.equal(inferEntry(flow,pool),workbench.id)
  assert.equal(run(unit(flow),'21').actual,flow.no)
  const ctx = joint()
  const result = run(ctx,'21')
  assert.equal(result.actual,flow.yes)
  assert.deepEqual(result.steps.map(s=>s.id), ['w','a','t','f'])
  assert.match(result.steps.at(-1).input,/score = 42/)
  assert.equal(run(ctx,'15').actual,flow.no)
  flow.operator = 'gte'
  assert.equal(run(ctx,'15').actual,flow.yes)
  const stamp = signature(ctx,initialInput(ctx))
  spare.text = '修改无关草稿'
  assert.equal(signature(joint(),initialInput(ctx)),stamp)
  flow.mapping = 'missing'
  assert.equal(run(joint(),'21').steps.at(-1).section,'condition')
  assert.notEqual(signature(joint(),initialInput(ctx)),stamp)
})

test('助理关闭工具后引用技能不能绕过开关，单测可独立核对输入和期望', () => {
  const { assistant, tool, skill, unit, joint } = setup()
  assistant.toolIds = []
  assert.equal(run(unit(assistant),'请帮忙巡检').pass,true)
  assert.equal(run(joint(),'3').steps.at(-1).section,'tools')
  assert.equal(run(unit(tool),'3','6').pass,true)
  assert.equal(run(unit(tool),'3','7').pass,false)
  assert.equal(run(unit(tool),'非数值').pass,false)
  assert.equal(run(unit(skill),'缺设备编号','命中').pass,true)
  assert.equal(run(unit(skill),'天气','未命中').pass,true)
  assert.equal(run(unit(skill),'天气','命中').pass,false)
})

test('工艺卡联调区分边界和缺值，工具单测使用自定义基准值', () => {
  const pool = clone(starter)
  const graph = assemble(pool,original)
  const context = mode => debugContext(mode,graph.tool,'',pool,true,graph)
  const joint = context('joint')
  assert.equal(execute(joint,initialInput(joint)).hits,3)
  graph.flow.limit = 0.2
  const result = execute(joint,initialInput(joint))
  assert.equal(result.hits,4)
  assert.equal(result.cases[2].actual,'提交审批')
  assert.equal(result.cases[3].steps.at(-1).kind,'skill')
  const unit = context('unit')
  assert.ok(execute(unit,{value:'11.37',target:'11.6',expected:'0.23'}).pass)
  graph.tool.key = 'offset'
  assert.equal(execute(joint,initialInput(joint)).cases[0].steps.at(-1).kind,'tool')
})

test('旧项目可导入并补齐新字段，拒绝错误的助理资源列表', () => {
  const { pool, assistant } = setup()
  const data = { format:'development-two-1', name:'巡检', description:'', template:'blank', items:pool, refs:{} }
  delete assistant.resourceIds
  const draft = parseProject(JSON.stringify(data))
  assert.deepEqual(draft.items.find(o=>o.id==='a').resourceIds,[])
  assistant.resourceIds = [1]
  assert.throws(()=>parseProject(JSON.stringify(data)),/资源列表格式错误/)
})

test('按来源区分同 ID 的项目与资源库对象，库引用不执行，检查失败定位到对应分类', () => {
  const { assistant, pool } = setup()
  const library = [{kind:'flow',id:'f',name:'巡检分派',available:true}, {kind:'skill',id:'s',name:'巡检规范',available:true}]
  const context = ()=>debugContext('joint',assistant,'a',pool,false,{},()=>library)
  const form = { value:'21', expected:'', selection:['project:flow:f','library:flow:f','library:skill:s'] }
  const result = execute(context(),form)
  assert.equal(result.hits,2)
  assert.deepEqual(result.cases.map(c=>c.actual),['转人工复核','引用可用'])
  assert.deepEqual(result.cases.map(c=>c.steps.filter(s=>s.kind==='tool').length),[1,0])
  assert.deepEqual(result.cases[0].steps.map(s=>s.id),['a','a','t','f'])
  library[0].available = false
  library[0].reason = '工作流扩展未开启'
  const after = execute(context(),form)
  assert.equal(after.hits,1)
  assert.equal(after.cases[1].reason,'工作流扩展未开启')
  assert.equal(after.cases[1].steps.at(-1).section,'extension:workflow')
  assert.notEqual(result.stamp,after.stamp)
})

test('未选中的工作流和工具不参与校验，指定多条路径独立传值和判断', () => {
  const { pool, assistant, joint, tool, flow } = setup()
  const other = { ...tool, id:'t2', name:'备用计算', text:'', key:'score' }
  const alternate = { ...flow, id:'f2', name:'备用分派', toolId:other.id }
  pool.push(other,alternate)
  assistant.flowIds.push('f2')
  assistant.toolIds.push('t2')
  const form = { value:'21', expected:'', selection:['project:flow:f'] }
  const one = execute(joint(),form)
  assert.ok(one.pass)
  other.text = '另一路'
  assert.equal(signature(joint(),form),one.stamp)
  form.selection.push('project:flow:f2')
  form.inputs = {'project:tool:t2':'2'}
  form.expectations = {'project:flow:f':flow.yes,'project:flow:f2':alternate.no}
  const two = execute(joint(),form)
  assert.equal(two.hits,2)
  assert.deepEqual(two.cases.map(c=>c.actual),[flow.yes,alternate.no])
  assistant.toolIds = [tool.id]
  assert.equal(execute(joint(),form).hits,1)
  assert.equal(execute(joint(),form).cases[1].steps.at(-1).section,'tools')
  assistant.flowIds = ['f']
  assert.match(execute(joint(),form).cases[0].reason,/移除/)
})

test('旧单选配置迁移、同类型重复引用去重和跨类型错误拦截', () => {
  const { pool,assistant } = setup()
  for(const key of ['skillIds','flowIds','toolIds']) delete assistant[key]
  Object.assign(assistant,{skillId:'s',toolId:'t',flowId:'f',toolOn:false})
  const data = { format:'development-two-1', name:'巡检', description:'', template:'blank', items:pool, refs:{} }
  const imported = parseProject(JSON.stringify(data))
  const item = imported.items.find(o=>o.id==='a')
  assert.deepEqual(item.skillIds,['s'])
  assert.deepEqual(item.toolIds,[])
  assert.deepEqual(item.flowIds,['f'])
  const migrated = {...imported,format:'development-two-2'}
  item.toolIds = ['t','t']
  assert.deepEqual(parseProject(JSON.stringify(migrated)).items.find(o=>o.id==='a').toolIds,['t'])
  item.toolIds.push('s')
  assert.throws(()=>parseProject(JSON.stringify(migrated)),/类型错误/)
  const rows = clone(starter)
  for (const a of rows.filter(o=>o.kind==='assistant')) {
    delete a.toolIds
    delete a.flowIds
    delete a.skillIds
    Object.assign(a,{skillOn:true,toolOn:false,flowOn:true})
  }
  const template = parseProject(JSON.stringify({...data,items:rows,template:'process',refs:original}))
  const guide = template.items.find(o=>o.id===original.assistant)
  assert.deepEqual(guide.flowIds,[original.flow])
  assert.deepEqual(guide.toolIds,[])
})


test('多工具直接联调合并各自返回值，资源库检查不覆盖本地结果', () => {
  const {pool, tool, assistant} = setup()
  pool.push({...tool,id:'t2',name:'长度',operation:'length',inputType:'string'})
  assistant.toolIds.push('t2')
  const ctx = debugContext('joint',assistant,'a',pool,false,{},()=>[{id:'t',kind:'tool',name:'库工具',available:true}])
  const form = {value:'4',selection:['project:tool:t','project:tool:t2','library:tool:t'],inputs:{'project:tool:t2':'示例输入'}}
  const result = execute(ctx, form)
  assert.equal(result.cases[0].actual,'巡检计分 = 8 · 长度 = 4')
})
