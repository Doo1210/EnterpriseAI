import assert from 'node:assert/strict'
import { assistantContents, changedSelections, importantTaskChanges, knowledgeContents } from '@/editProtection'
import type { AutomationDraft } from '@/stores/personalAutomations'

assert.equal(changedSelections(['a', 'b'], ['b', 'a']).size, 0)
assert.equal(changedSelections(['a', 'b'], ['a']).size, 1)
assert.equal(changedSelections(['a', 'b'], ['b', 'c']).size, 2)
assert.equal(changedSelections([], ['a', 'a']).size, 1)

const doc = { title: '手册', text: '简介', paragraphs: [{ heading: '流程', body: '检查清单' }] }
const saved = knowledgeContents([doc])
assert.equal(knowledgeContents([{ ...doc, title: '说明' }, { title: '', text: '' }]), saved)
assert.notEqual(knowledgeContents([{ ...doc, text: '新简介' }]), saved)
assert.notEqual(knowledgeContents([{ ...doc, paragraphs: [{ heading: '流程', body: '修改' }] }]), saved)
assert.notEqual(knowledgeContents([]), saved)

const assistant = { name: '助理', description: '', instructions: '', resourceIds: ['a', 'b'], allowedUserIds: [] }
const config = assistantContents(assistant, '说明')
assert.equal(assistantContents({ ...assistant, name: '新名称', resourceIds: ['b', 'a'] }, '说明'), config)
assert.notEqual(assistantContents(assistant, '新说明'), config)
assert.notEqual(assistantContents({ ...assistant, resourceIds: ['b'] }, '说明'), config)
assert.notEqual(assistantContents({ ...assistant, assetBindings: { service: 'c' } }, '说明'), config)

const original: AutomationDraft = {
  name: '日报', instruction: '汇总进度', frequency: 'weekly', startAt: '2026-12-14T09:00',
  weekdays: [1, 3], interval: 1, timeZone: 'Asia/Shanghai',
}
const warn = (changes: Partial<AutomationDraft>) => importantTaskChanges(original, { ...original, ...changes },
  { customRule: '系统生成', startAt: '2026-12-14T13:00' })
assert.equal(warn({ name: '新名称', target: 'new_each' }), false)
assert.equal(warn({ instruction: '汇总风险' }), true)
assert.equal(warn({ frequency: 'hourly', startAt: '2026-12-14T13:00' }), false)
assert.equal(warn({ frequency: 'daily', startAt: '2026-12-14T13:00' }), false)
assert.equal(warn({ frequency: 'custom', customRule: '系统生成' }), false)
assert.equal(warn({ frequency: 'custom', customRule: '0 8 * * 1' }), true)
assert.equal(warn({ weekdays: [3, 1] }), false)
assert.equal(warn({ weekdays: [1, 3, 4] }), false)
assert.equal(warn({ weekdays: [1, 4] }), true)
assert.equal(warn({ interval: 2, startAt: '2026-12-14T10:00' }), true)
assert.equal(warn({ monthDay: 24, customRule: '0 8 * * 1' }), false)
console.log('Edit protection checks passed.')
