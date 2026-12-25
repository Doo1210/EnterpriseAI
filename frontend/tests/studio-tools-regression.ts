import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { useDevelopmentStore, displayPath } from '@/stores/development'
import { changedPaths, commitChanges, compare, discard, fileDiff, pathsBetween, stage, staged, unstaged } from '@/studioChanges'
import { reviewChanges } from '@/studioReview'
import { breakpoint, pauseAt } from '@/studioDebug'

setActivePinia(createPinia())
const studio = useDevelopmentStore().forMember('lin')
const [p, other] = studio.projects
const releases = p.releases.length
const initial = p.scm.commits[0]
const proposal = p.threads[0].messages[0].proposal!
assert.equal(proposal.status, 'pending')
assert.deepEqual(changedPaths(p), [])
assert.equal(reviewChanges(p).paths.length, 0)
p.scm.reviewBase = 'main'
assert(reviewChanges(p).findings.some(f => f.path === 'src/validate.ts'))

const file = 'src/index.ts'
const original = p.source[file]
p.source[file] = '// 说明\n' + original + '// 测试\n'
p.source[displayPath] = proposal.after
proposal.status = 'accepted'
assert.equal(changedPaths(p).length, 2)
const diff = fileDiff(original, p.source[file])
assert.equal(diff.starts.length, 2)
assert.equal(diff.merge(0, false), original + '// 测试\n')
p.scm.index.source[file] = diff.merge(0, true)
assert.equal(p.scm.index.source[file], '// 说明\n' + original)
stage(p, [displayPath])
assert.equal(staged(p).length, 2)
stage(p, [displayPath], true)
assert.deepEqual(staged(p), [file])
p.scm.message = '补充入口说明'
p.diffFile = file
p.scm.comparison = 'index'
commitChanges(p, '测试成员')
const head = p.scm.commits[0]
assert.equal(p.scm.comparison, head)
assert.equal(head.source[file], '// 说明\n' + original)
assert.deepEqual(pathsBetween(...compare(p, head)), [file])
assert.equal(initial.source[file], original)
assert.equal(unstaged(p).length, 2)
assert.equal(staged(p).length, 0)
discard(p, [file])
assert.deepEqual(changedPaths(p), [displayPath])
assert.equal(p.releases.length, releases)
assert.equal(other.scm.commits.length, 1)
assert.deepEqual(changedPaths(other), [])

p.source['src/added.ts'] = 'export const value = 1'
stage(p, ['src/added.ts'])
p.source['src/added.ts'] += '0'
p.scm.message = '新增示例'
commitChanges(p, '测试成员')
assert.equal(p.scm.commits[0].source['src/added.ts'], 'export const value = 1')
assert.equal(p.source['src/added.ts'], 'export const value = 10')
assert(pathsBetween(...compare(p, head)).includes(file))
p.active = file
breakpoint(p, 5)
pauseAt(p, file, 5)
assert(p.debugger.paused && p.debugger.breaks[0].line === 5)
assert(!other.debugger.paused && !other.debugger.breaks.length)

setActivePinia(createPinia())
const reset = useDevelopmentStore().forMember('lin').projects[0]
assert.deepEqual(changedPaths(reset), [])
assert.equal(reset.scm.commits.length, 2)
assert.equal(reset.debugger.breaks.length, 0)
console.log('开发区项目隔离、分块暂存、提交历史、调试状态和重置验证通过')
