import test from 'node:test'
import assert from 'node:assert/strict'
import { composition, configured, examples, issue, original, run, seed } from './scenario.mjs'

const byId = Object.fromEntries(seed.map(item => [item.id, item]))
const baseline = Object.fromEntries(Object.entries(original).map(([kind, id]) => [kind, byId[id]]))

test('阈值从 0.30 调至 0.20 后仅工艺卡 A 改变去向，四张样本均通过且原件不变', () => {
  const snapshot = structuredClone({ seed, original, examples })
  const draft = structuredClone(baseline)
  assert.equal(draft.flow.limit, 0.30)
  const before = examples.map(card => run(baseline, card))
  assert.deepEqual(before.map(r => r.pass), [false, true, true, true])
  assert.equal(before[0].end, '提交审批')

  draft.flow.limit = 0.20
  const after = examples.map(card => run(draft, card))
  assert.deepEqual(after.map(r => [r.d, r.end, r.pass]), [
    [0.28, '人工复核', true],
    [0.12, '提交审批', true],
    [0.20, '提交审批', true],
    [null, '退回补录', true],
  ])
  assert.deepEqual({ seed, original, examples }, snapshot)
  assert.deepEqual(examples.map(card => run(baseline, card)), before)
})

test('旧工具返回 offset，调用在进入工作流前中止', () => {
  const result = run({ ...baseline, tool: byId.inch }, examples[0])
  assert.equal(result.pass, false)
  assert.equal(result.end, '调用中止')
  assert.equal(result.kind, 'tool')
  assert.match(result.why, /offset.*deviationMm/)
  assert.equal(result.steps.at(-1).key, 'tool')
})

test('缺少任一前置对象时停在缺项，不执行后续步骤', () => {
  for (const kind of ['plugin', 'assistant', 'skill', 'tool']) {
    const result = run({ ...baseline, [kind]: null }, examples[0])
    assert.equal(result.end, '调用中止')
    assert.equal(result.pass, false)
    assert.equal(result.kind, kind)
    assert.match(result.why, /缺少/)
    assert.equal(result.steps.at(-1).key, kind)
  }
})

test('实测值为空时在技能处退回，后续工具不兼容也不会触发调用', () => {
  const result = run({ ...baseline, tool: byId.inch }, examples.find(card => card.id === 'D'))
  assert.equal(result.end, '退回补录')
  assert.equal(result.pass, true)
  assert.deepEqual(result.steps.map(step => step.key), ['plugin', 'assistant', 'skill'])
})

test('阈值为空或不是有限数时阻止运行，零仍是有效阈值', () => {
  for (const limit of [null, '', NaN, Infinity, 0.125, 1001, -0.01]) {
    const flow = { ...baseline.flow, limit }
    assert.ok(issue(flow))
    assert.equal(run({ ...baseline, flow }, examples[0]).end, '调用中止')
  }
  assert.equal(issue({ ...baseline.flow, limit: 0 }), '')
})

test('选择助理时带入已有引用，保留工作台，能力移除后明确留空', () => {
  const picked = composition(seed, original, 'qa', configured)
  assert.deepEqual(picked, { plugin:'board', assistant:'qa', skill:'newRules', tool:'delta', flow:'precise' })
  const pool = seed.filter(o=>o.id!=='newRules')
  assert.equal(composition(pool, original, 'qa', configured).skill, '')
  assert.deepEqual(composition(pool, picked, 'guide', configured), original)
  assert.equal(original.assistant, 'guide')
})

test('工作台未按约定传入工艺卡时，后续四个对象都不执行', () => {
  const plugin = {...baseline.plugin, key:'invalidField'}
  const wrong = run({...baseline, plugin}, examples[0])
  assert.equal(wrong.kind,'plugin')
  assert.equal(wrong.pass,false)
  assert.equal(wrong.steps.length,1)
})
