import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assemble, clone, original, starter } from '../src/views/developmentTwo/project.mjs'
import { blankObject, ticketDemo } from '../src/views/developmentTwo/objects.mjs'
import { conversationExamples, conversationStamp, runConversation } from '../src/views/developmentTwo/conversationRun.mjs'

function fixture(process = false) {
  const pool = clone(process ? starter : ticketDemo)
  const graph = process ? assemble(pool,original) : {}
  const assistant = pool.find(o=>o.kind==='assistant')
  const context = { assistant, pool, graph, process }
  return { pool, assistant, graph, context, run:request=>runConversation({ ...context, request }) }
}
const ids = result => result.steps.map(s=>s.id)

test('报修、派单与同时处理两项的三个提示只调用关联能力', () => {
  const { context, run } = fixture()
  const [screen,dispatch,both] = conversationExamples(context).map(run)
  assert.deepEqual(ids(screen.cases[0]),['service','screen','size','description-check'])
  assert.deepEqual(ids(dispatch.cases[0]),['service','priority-check','priority-score','route'])
  assert.equal(screen.cases.length,1)
  assert.equal(dispatch.cases.length,1)
  assert.deepEqual(both.cases.map(ids), [ids(screen.cases[0]),ids(dispatch.cases[0])])
  assert.deepEqual(both.cases.map(c=>c.actual),['信息完整','紧急派单'])
  const steps = both.cases[1].steps
  assert.equal(steps[2].input,'priority = 2')
  assert.equal(steps[2].result,'score = 4')
  assert.equal(steps[3].input,'计算优先级得分.score = 4')
  assert.match(both.explanation,/故障.+工单初筛规范.+停机.+优先级评估规范/)
})

test('工具关闭只阻断相关路径，修复和改阈值后重试原请求，保留原始结果', () => {
  const { context, assistant, pool, run } = fixture()
  const request = conversationExamples(context)[2]
  assistant.toolIds = ['size']
  const before = run(request)
  assert.equal(before.pass,false)
  assert.deepEqual(before.cases.map(c=>c.pass),[true,false])
  const problem = before.cases[1].steps.at(-1)
  assert.equal(problem.id,assistant.id)
  assert.equal(problem.section,'tools')
  assert.equal(before.stamp,conversationStamp(context))
  assistant.toolIds.push('priority-score')
  assert.notEqual(before.stamp,conversationStamp(context))
  const repaired = run(request)
  assert.equal(repaired.pass,true)
  assert.equal(repaired.cases[1].actual,'紧急派单')
  pool.find(o=>o.id==='route').limit = 4
  assert.notEqual(repaired.stamp,conversationStamp(context))
  assert.equal(run(request).cases[1].actual,'排队处理')
  assert.equal(repaired.cases[1].actual,'紧急派单')
  assert.equal(before.cases[1].pass,false)
})

test('缺值追问后补充新一轮数值，设备号不作为优先级，未调用的工具不出现在步骤里', () => {
  const { run } = fixture()
  const request = '设备编号 103 停机，请派单'
  const pending = run(request)
  assert.equal(pending.needsValue,true)
  assert.match(pending.answer,/请补充优先级/)
  assert.deepEqual(ids(pending.cases[0]),['service','priority-check'])
  assert.equal(run(request+'\n3').cases[0].steps[2].value,6)
  assert.equal(run(request+'\n优先级是 2').cases[0].steps[2].value,4)
  assert.equal(run('机床 A-23 停机，优先级为 0').cases[0].actual,'排队处理')
})

test('未命中时不走默认路径，编辑技能触发词立即生效，旧样例不会绕过配置', () => {
  const { run, pool, context } = fixture()
  assert.deepEqual(run('你好').cases,[])
  const prompt = conversationExamples(context)[0]
  const screen = pool.find(o=>o.id==='screen')
  screen.trigger='检修'
  assert.equal(run(prompt).unmatched,true)
  assert.equal(run('请进行设备检修').pass,true)
  assert.equal(run(conversationExamples(context)[0]).pass,true)
  assert.equal(run('请运行统计文本长度，测试').cases[0].actual,'2')
  assert.equal(run('summary = 测试字符').cases[0].actual,'4')
})

test('对话按工艺卡实际参数计算，改阈值后重试可改判，缺实测值不继续调用', () => {
  const { graph, context, run } = fixture(true)
  const [request,,incomplete] = conversationExamples(context)
  const before = run(request)
  assert.deepEqual(ids(before.cases[0]),['guide','rules','delta','review'])
  assert.equal(before.cases[0].actual,'提交审批')
  graph.flow.limit = 0.2
  assert.equal(run(request).cases[0].actual,'人工复核')
  const custom = run('目标值 11.00，实测 11.2，工艺卡送审')
  assert.equal(custom.cases[0].actual,'提交审批')
  assert.equal(custom.cases[0].steps[2].result,'deviationMm = 0.2')
  const stop = run(incomplete)
  assert.deepEqual(ids(stop.cases[0]),['guide','rules'])
  assert.equal(stop.cases[0].actual,'退回补录')
  assert.equal(stop.needsValue,true)
  assert.equal(run(incomplete+'\n实测值 10.5').cases[0].actual,'人工复核')
})

test('工艺卡的规范引用缺失时停止调用，工具输出字段错误只展示一次实际调用', () => {
  const { graph, assistant, run } = fixture(true)
  const request = '请校核工艺卡 A，实测 10.28 mm'
  assistant.skillIds = []
  const missing = run(request).cases[0]
  assert.deepEqual(ids(missing),['guide'])
  assert.equal(missing.steps[0].section,'skills')
  assistant.skillIds = [graph.skill.id]
  graph.tool.key = 'offset'
  const mismatch = run(request).cases[0]
  assert.deepEqual(ids(mismatch),['guide','rules','delta'])
  assert.match(mismatch.reason,/offset = 0.28.*deviationMm/)
  assert.equal(mismatch.pass,false)
})

test('新建对象和另一个项目助理独立匹配，映射不符时可追溯实际工具输出', () => {
  const { pool, run, context } = fixture()
  const assistant = { ...blankObject('assistant','a','抽检助理'),text:'按抽检规范核对',skillIds:['s'],toolIds:['t'],flowIds:['f'] }
  const skill = { ...blankObject('skill','s','抽检规范'), text:'抽查批次',trigger:'抽检',toolId:'t' }
  const tool = { ...blankObject('tool','t','计算数量'), text:'调整数量',inputType:'number',inputKey:'total',operation:'double',key:'count' }
  const flow = { ...blankObject('flow','f','抽样检查'),toolId:'t',mapping:'missing' }
  pool.push(assistant,skill,tool,flow)
  const prompt = '抽检 total=8'
  assert.equal(run(prompt).unmatched,true)
  context.assistant = assistant
  const result = run(prompt)
  const failed = result.cases[0].steps.at(-1)
  assert.equal(result.pass,false)
  assert.equal(failed.id,'f')
  assert.equal(failed.input,'计算数量.count = 16')
  assert.equal(failed.section,'condition')
  flow.mapping = 'count'
  assert.equal(run(prompt).cases[0].actual,'转人工复核')
  assert.equal(run('机床故障需要报修').unmatched,true)
})

test('只核对指定的资源库引用，授权失效时指回助理对应分类，同名对象按来源选择', () => {
  const { run, context } = fixture()
  const library = {kind:'flow', id:'route', name:'工单分派流程', available:true}
  context.lookup = ()=>[library,{ kind:'tool',id:'a',name:'读取文档',available:true }]
  const prompt = '请核对资源库中的工单分派流程'
  const result = run(prompt)
  assert.equal(result.cases.length,1)
  assert.deepEqual(ids(result.cases[0]),['service','service'])
  assert.match(result.answer,/未执行外部调用/)
  assert.equal(run('工单分派流程，2').cases[0].actual,'紧急派单')
  library.available=false
  library.reason='授权失效'
  assert.notEqual(conversationStamp(context),result.stamp)
  const denied = run(prompt).cases[0]
  assert.equal(denied.pass,false)
  assert.equal(denied.reason,'授权失效')
  assert.equal(denied.steps.at(-1).section,'extension:workflow')
})
