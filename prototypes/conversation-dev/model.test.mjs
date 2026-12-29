import test from 'node:test'
import assert from 'node:assert/strict'
import { seed, clone, original, fromText, sampleFrom, evaluate, chat, fresh, examples, guess } from './model.mjs'

test('不同会话独立保持搭配、消息和样本',()=>{
  const a=chat('a','A'), b=chat('b','B')
  a.links.tool='inch'
  a.messages.push({text:'test'})
  a.custom=sampleFrom('偏差 0.25 mm 应转人工复核')
  assert.equal(b.custom,null)
  assert.equal(b.messages.length,0)
  assert.deepEqual(b.links,original)
  assert.equal(guess('检查工具字段',seed,a.links),'inch')
})
test('生成建议时不写草稿，只接受清楚且合法的阈值',()=>{
  const flow=seed.find(r=>r.id==='review')
  assert.equal(fromText(flow,'阈值改成0.20 mm').next,.2)
  for(const s of ['不要改成 0.2','改为 -2','改成 0.222','改为 0.1 或 0.2','改成 0.2 吗？','改成大于等于0.2'])assert.equal(fromText(flow,s),null)
  assert.equal(flow.limit,.30)
})
test('其余四类对象支持正文、输出字段和操作名称变更',()=>{
  const make=k=>fresh(k,'x','示例','工作台')
  assert.equal(fromText(make('plugin'),'操作名称改为「复核」').next,'复核')
  assert.equal(fromText(make('tool'),'字段改成 offset').key,'key')
  assert.equal(fromText(make('tool'),'字段改为 99XX'),null)
  for(const k of ['assistant','skill'])assert.ok(fromText(make(k),'追加：记录批次。').next.includes('记录批次。'))
})
test('验证记录保留修改时的字段和样本，旧报告与新草稿隔离',()=>{
  const rows=clone(seed)
  const outcome=sampleFrom('偏差0.25毫米应转人工复核')
  const cases=[...examples,{id:'added',value:10+outcome.delta,expected:outcome.expected}]
  const before=evaluate(rows,original,cases)
  rows.find(r=>r.id==='review').limit=.2
  const after=evaluate(rows,original,cases)
  assert.notEqual(after.basis,before.basis)
  assert.equal(before.graph.flow.limit,.30)
  assert.equal(before.cases.filter(e=>e.pass).length,3)
  assert.equal(after.cases.filter(e=>e.pass).length,5)
  assert.notEqual(evaluate(rows,original).basis,after.basis)
})
