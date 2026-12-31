import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { copyWorkspaceFile } from '@/projectTransfer'
import { prepareAttachments } from '@/conversationAttachments'
import { demoStorage } from '@/demoStorage'
import { usePlatformStore } from '@/stores/platform'
import { useSharedWorkspacesStore, etWorkspaceId } from '@/stores/sharedWorkspaces'
import { usePersonalAutomationsStore } from '@/stores/personalAutomations'
import { useEtDrawingReviewStore } from '@/stores/etDrawingReview'
import { useScenarioTaskStore } from '@/stores/scenarioTasks'
import type { TransferRequest, TransferItem } from '@/workspaceTransfer'

demoStorage.clear()
setActivePinia(createPinia())
const platform = usePlatformStore()
platform.setCurrentUser('lin')
const shared = useSharedWorkspacesStore()
const tasks = usePersonalAutomationsStore()
const get = (id: string) => shared.workspaces.find(space => space.id === id)!
const read = 'demo-tender-research'
const edit = 'demo-customer-delivery'
const file = (spaceId: string, index = 0): TransferItem => {
  const { id, name, folderId } = get(spaceId).files[index]!
  return { id, name, folderId, spaceId, kind: 'file' }
}
const source = file(read)
const transfer = (items: TransferItem[], options: Partial<TransferRequest> = {}) =>
  shared.transferEntries({ action: 'copy', target: {}, items, userId: 'lin', ...options })
const move = { action: 'move' as const, confirmedMove: true }
const taskDraft = { name: '检查进展', instruction: '列出下一步', frequency: 'daily' as const, startAt: '2026-12-01T18:00', timeZone: 'Asia/Shanghai' }
assert.equal(platform.resolveConversationDirectory({ spaceId: read }), undefined)
assert.equal(platform.createConversation('default', '只读空间', { spaceId: read }), undefined)
assert.equal(tasks.save({ ...taskDraft, directory: { spaceId: read } }), undefined)
assert(!shared.editableWorkspaces.some(space => space.id === read))
assert.equal(transfer([source], move).results[0]?.status, 'failed')
assert.equal(transfer([source], { target: { spaceId: read } }).results[0]?.status, 'failed')
assert.equal(transfer([source], { userId: 'zhou' }).results[0]?.status, 'failed')
const review = useEtDrawingReviewStore()
const reviewDir = { spaceId: etWorkspaceId, folderId: 'files' }
const reviewFiles = platform.resolveConversationDirectory(reviewDir)!.files
assert.deepEqual(reviewFiles.map(entry => entry.name), ['南区产线电气图纸-V1.dxf', '南区产线电气图纸-V2.dxf', '材料清单 V1.csv'])
assert(reviewFiles.every(entry => !!entry.content))
const reviewFolder: TransferItem = { spaceId: etWorkspaceId, id: 'files', name: '共享资料', kind: 'folder' }
const exported = transfer([reviewFolder]).results[0]!
assert.equal(exported.status, 'done')
assert.deepEqual(exported.fileIds.map(id => platform.myFiles.find(entry => entry.id === id)?.content), reviewFiles.map(entry => entry.content))
assert(shared.renameEntry(etWorkspaceId, 'folder', 'files', '项目资料'))
assert(shared.moveEntry(etWorkspaceId, 'folder', 'files', 'checklists'))
assert.equal(platform.resolveConversationDirectory(reviewDir)?.path, '共享空间 / 南区产线 · 电气图纸评审 / 已确认的检查清单 / 项目资料')
assert(shared.moveEntry(etWorkspaceId, 'folder', 'files'))
assert(shared.setMember(etWorkspaceId, 'zhou', 'view'))
platform.setCurrentUser('zhou')
assert.equal(platform.resolveConversationDirectory(reviewDir), undefined)
assert(!shared.deleteEntry(etWorkspaceId, 'folder', 'files'))
assert.equal(await copyWorkspaceFile(file(etWorkspaceId)).text(), get(etWorkspaceId).files[0]!.content)
platform.setCurrentUser('lin')
const priorDrawing = file(etWorkspaceId)
assert(shared.removeMember(etWorkspaceId, 'zhou'))
platform.setCurrentUser('zhou')
assert(!review.hasWorkspaceAccess && !review.drawingFor('V1'))
assert.throws(() => copyWorkspaceFile(priorDrawing), /无权读取/)
assert.equal(transfer([priorDrawing], { userId: 'zhou' }).results[0]?.status, 'failed')
platform.setCurrentUser('lin')
assert(shared.setMember(etWorkspaceId, 'zhou', 'edit'))
platform.setCurrentUser('zhou')
const draft = { version: 'V2' as const, assistantName: '图纸助理', scope: '整张图纸',
  findings: [{ layer: '底板', entityIndices: [0], evidence: '测试依据', conclusion: '已复核' }] }
for (let i = 0; i < 2; i++) {
  review.setDraft(draft)
  assert(review.confirmDraft('V2'))
}
const checklists = get(etWorkspaceId).files.filter(entry => entry.folderId === 'checklists')
assert.deepEqual(checklists.map(entry => entry.name), ['出图检查清单 · V2.md', '出图检查清单 · V2 (2).md'])
assert(checklists.every(entry => entry.content.includes('已复核')))
assert.equal(review.confirmed.length, 2)
assert(shared.deleteEntry(etWorkspaceId, 'folder', 'checklists'))
assert.equal(review.confirmed.length, 0)
assert(!get(etWorkspaceId).files.some(entry => entry.folderId === 'checklists'))
review.setDraft(draft)
assert(review.confirmDraft('V2'))
assert(get(etWorkspaceId).files.some(entry => !entry.folderId && entry.name === '出图检查清单 · V2.md'))
const scenarios = useScenarioTaskStore()
const delivery = scenarios.createEventTask({
  scenarioId: 'et-review', objectId: etWorkspaceId, objectTitle: get(etWorkspaceId).name, objectVersion: 'V2', evidence: [],
})!
assert(delivery)
platform.setCurrentUser(delivery.assigneeId)
if (delivery.status === 'blocked') {
  assert(scenarios.restoreConnection('connection-business'))
  assert(scenarios.retryTask(delivery.id))
}
await new Promise(resolve => setTimeout(resolve, 1000))
assert(scenarios.reviewTask(delivery.id, 'confirm', '已确认交付'))
assert.equal(delivery.status, 'completed')
const report = get(etWorkspaceId).files.find(entry => entry.folderId === 'deliveries')!
assert(report.content.includes('已确认交付'))
platform.setCurrentUser('lin')
assert.equal(transfer([{ ...report, spaceId: etWorkspaceId, kind: 'file' }]).results[0]?.status, 'done')
assert.equal(transfer([{ ...reviewFolder, name: '项目资料' }], { ...move, target: { spaceId: edit } }).results[0]?.status, 'done')
assert(!review.drawingFor('V1') && !review.materials)
assert(!platform.resolveConversationDirectory(reviewDir))
assert(get(edit).files.some(entry => entry.name === '材料清单 V1.csv'))
const copied = transfer([source, file(edit)])
assert.deepEqual(copied.results.map(item => item.status), ['done', 'done'])
const copyId = copied.results[0]!.fileIds[0]!
assert.notEqual(copyId, source.id)
assert.equal(platform.myFiles.find(item => item.id === copyId)?.content, get(read).files[0]!.content)
assert(platform.renameWorkspaceEntry('file', copyId, '独立副本.csv'))
assert.equal(file(read).name, source.name)
assert.equal(transfer([file(edit)]).conflicts.length, 1)
assert.equal(transfer([file(edit)], { conflict: 'skip' }).results[0]!.status, 'skipped')
assert.equal(transfer([file(edit)], { conflict: 'keep' }).results[0]!.detail, '本周交付计划 (2).md')
const folder: TransferItem = { id: 'folder-delivery', name: '设计交付', kind: 'folder' }
const personal = { folderId: 'folder-review' }
assert.equal(transfer([folder], { target: personal }).results[0]?.status, 'failed')
const batch = transfer([folder, { ...source, id: 'missing' }], { target: { spaceId: edit } })
assert.deepEqual(batch.results.map(item => item.status), ['done', 'failed'])
const imported = get(edit).folders.find(item => item.name === folder.name)!
const child = get(edit).folders.find(item => item.parentId === imported.id)!
assert(child && child.id !== personal.folderId)
assert(get(edit).files.some(item => item.folderId === child.id && item.name === '设计交付检查清单.md'))
const directory = { spaceId: edit, folderId: child.id }
const chatId = platform.createConversation('default', '关联会话', directory)!
assert(chatId)
const previousFiles = get(edit).files.map(entry => entry.id)
assert(platform.setConversationPermission(chatId, 'read-only'))
const attachments = await prepareAttachments([copyWorkspaceFile(source)], [])
assert.equal(attachments[0]?.content, get(read).files[0]?.content)
await platform.sendConversationMessage(chatId, '', [], undefined, { attachments })
const turn = platform.personalConversations.find(item => item.id === chatId)!.messages[0]!
assert.equal(turn.attachments?.[0]?.name, source.name)
assert.equal(turn.references?.length ?? 0, 0)
assert.deepEqual(get(edit).files.map(entry => entry.id), previousFiles)
assert(platform.setConversationPermission(chatId, 'directory-write'))
const task = tasks.save({ ...taskDraft, target: 'session', sessionId: chatId })!
assert(task)
const recurring = tasks.save({ ...taskDraft, target: 'new_each', directory })!
assert(recurring)
platform.setCurrentUser('zhou')
assert(shared.setMember(edit, 'lin', 'view'))
platform.setCurrentUser('lin')
assert.equal(platform.resolveConversationDirectory(directory), undefined)
assert.match(platform.conversationRuntime(chatId)!.blockedReason, /仅可查看/)
assert.equal(tasks.save({ ...taskDraft, target: 'session', sessionId: chatId }), undefined)
assert.equal((await tasks.runNow(task.id))?.outcome, 'failed')
assert.equal((await tasks.runNow(recurring.id))?.outcome, 'failed')
assert.equal(task.status, 'active')
assert.equal(transfer([source], { target: directory }).results[0]?.status, 'failed')
platform.setCurrentUser('zhou')
assert(shared.setMember(edit, 'lin', 'edit'))
platform.setCurrentUser('lin')
assert.equal((await tasks.runNow(task.id))?.outcome, 'simulated')
const movedFolder: TransferItem = { spaceId: edit, id: imported.id, name: imported.name, kind: 'folder' }
assert.equal(transfer([movedFolder], { ...move, target: { spaceId: edit, folderId: 'materials' } }).results[0]?.status, 'done')
assert.match(platform.resolveConversationDirectory(directory)!.path, /交付准备 \/ 设计交付 \/ 评审资料/)
const moved = { ...movedFolder, folderId: 'materials' }
const another = shared.createWorkspace('第二个空间')!
const destination = { spaceId: another }
assert.equal(transfer([moved], { action: 'move', target: destination }).results[0]?.status, 'failed')
assert.equal(transfer([moved], { ...move, target: destination }).results[0]?.status, 'done')
assert(!platform.resolveConversationDirectory(directory))
assert(platform.conversationRuntime(chatId)!.blockedReason)
assert.equal((await tasks.runNow(task.id))?.outcome, 'failed')
assert(!get(another).files.some(item => item.name === source.name))
assert(get(another).files.some(item => item.name === '设计交付检查清单.md'))
assert(platform.personalConversations.find(item => item.id === chatId)!.messages.length > 0)
const cloudFile = file(another)
const before = platform.myFiles.length
const write = demoStorage.set
try {
  demoStorage.set = function (key, value) {
    if (key.includes('platform-prototype')) throw new Error('模拟写入失败')
    return write.call(this, key, value)
  }
  assert.equal(transfer([cloudFile], move).results[0]?.status, 'failed')
} finally {
  demoStorage.set = write
}
assert.equal(platform.myFiles.length, before)
assert.equal(file(another).id, cloudFile.id)
assert.equal(transfer([cloudFile], move).results[0]?.status, 'done')
assert(!get(another).files.some(item => item.id === cloudFile.id))
assert.equal(platform.myFiles.length, before + 1)
const project = platform.createWorkspaceFolder('文件引用范围')!
const bound = { folderId: project.id }
const leaf = platform.createWorkspaceFolder('子目录', project.id)!
const freshId = transfer([source], { target: bound }).results[0]!.fileIds[0]!
const inner = { id: freshId, name: source.name, kind: 'file' as const, folderId: project.id }
assert.equal(transfer([inner], { ...move, target: { folderId: leaf.id } }).results[0]?.status, 'done')
assert(platform.resolveConversationDirectory(bound)?.files.some(item => item.id === freshId))
assert.equal(transfer([{ ...inner, folderId: leaf.id }], move).results[0]?.status, 'done')
assert(!platform.resolveConversationDirectory(bound)?.files.some(item => item.id === freshId))
assert(platform.myFiles.some(item => item.id === freshId))
const payload = { name: '资料.pdf', size: 1024 * 1024, type: 'pdf' as const, dataUrl: 'data:application/pdf;base64,AA==', content: '' }
assert(shared.addFile(another, payload))
const binary = file(another, get(another).files.length - 1)
const attachmentFile = copyWorkspaceFile(binary)
assert.equal(attachmentFile.type, 'application/pdf')
assert.deepEqual(await attachmentFile.bytes(), Uint8Array.of(0))
const personalId = transfer([binary]).results[0]!.fileIds[0]!
assert.equal(platform.myFiles.find(item => item.id === personalId)?.dataUrl, payload.dataUrl)
const full = transfer([binary], { ...move, conflict: 'keep' })
assert.equal(full.results[0]?.status, 'failed')
assert.match(full.results[0]!.detail, /存储空间不足/)
assert(get(another).files.some(item => item.id === binary.id))
console.log('Workspace transfers passed: roles, independent copies, collisions, nested folders, rollback, work roots and automation recovery.')
