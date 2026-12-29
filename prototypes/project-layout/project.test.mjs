import test from 'node:test'
import assert from 'node:assert/strict'
import {assemble,starter,original,clone,testSuite,validate,hash} from './project.mjs'

test('两种布局共用对象，修改阈值使原结果过期且不改变基线',()=>{
  const draft=assemble(clone(starter),original)
  const prev=testSuite(draft)
  assert.equal(prev.hits,3)
  draft.flow.limit=.20
  assert.notEqual(prev.stamp,hash(draft))
  const r=testSuite(draft)
  assert.equal(r.hits,4)
  assert.deepEqual(r.cases[3].steps.map(s=>s.key),['plugin','assistant','skill'])
  assert.equal(assemble(starter,original).flow.limit,.3)
})
test('助理缺少引用或关闭独立工具时阻止联调',()=>{
  const g=assemble(clone(starter),original)
  for(const flag of ['skillIds','flowIds','toolIds']){
    const ids=g.assistant[flag];g.assistant[flag]=[]
    assert.equal(validate(g)[0].kind,'assistant')
    assert.equal(testSuite(g).cases.length,0)
    g.assistant[flag]=ids
  }
})
test('组合只读引用实际选中对象，校验入口和工具字段',()=>{
  const g=assemble(clone(starter),{...original,tool:'inch'})
  g.assistant.toolIds.push('inch')
  assert.equal(validate(g)[0].kind,'tool')
  g.tool.key='deviationMm'
  g.plugin.key='bad'
  assert.equal(validate(g)[0].kind,'plugin')
  assert.equal(validate(assemble(starter,original)).length,0)
})
