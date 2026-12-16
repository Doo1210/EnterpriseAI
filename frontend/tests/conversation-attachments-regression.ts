import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { attachmentIssue, prepareAttachments } from '@/conversationAttachments'
import { demoStorage } from '@/demoStorage'
import { usePlatformStore } from '@/stores/platform'

// Test the deployment defaults without allocating a 200 MiB image batch.
const MiB = 1024 * 1024
function sample(type: string, size: number) {
  const sourceFile = new File([], 'sample', { type })
  Object.defineProperty(sourceFile, 'size', { value: size })
  return { name: sourceFile.name, sourceFile, content: '' }
}
const full = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].map(type => sample(type, 50 * MiB))
assert.equal(attachmentIssue([...full, sample('application/pdf', 300 * MiB), sample('image/svg+xml', 1)]), undefined)
assert.match(attachmentIssue([...full, sample('image/png', 1)])!, /200 MiB/)
assert.match(attachmentIssue([sample('image/jpeg', 50 * MiB + 1)])!, /50 MiB/)
const twenty = Array.from({ length: 20 }, () => sample('image/gif', 1))
assert.equal(attachmentIssue(twenty), undefined)
assert.match(attachmentIssue([...twenty, sample('image/webp', 1)])!, /20 张/)
await assert.rejects(prepareAttachments([new File(['bad'], 'bad.png', { type: 'image/png' })], []), /图片内容/)

demoStorage.clear()
setActivePinia(createPinia())
const platform = usePlatformStore()
platform.setCurrentUser('lin')
const id = platform.createConversation('default')!
assert(id)
await assert.rejects(platform.sendConversationMessage(id, '', [], undefined, { attachments: [...full, ...full] }), /200 MiB/)
const binaries = [new File([new Uint8Array([255, 0, 1])], '原始.bin'), new File([], '原始.bin')]
const attachments = await prepareAttachments(binaries, [])
await platform.sendConversationMessage(id, '', [], undefined, { attachments })
const branch = platform.forkConversation(id)!
assert(branch)
await nextTick()
setActivePinia(createPinia())
const restored = usePlatformStore()
for (const key of [id, branch]) {
  const chat = restored.conversations.find(item => item.id === key)!
  const originals = chat.messages[0]!.attachments!
  assert.equal(originals.length, 2)
  assert.equal(originals[0]!.sourceFile, binaries[0])
  assert.equal(originals[1]!.sourceFile, binaries[1])
}
console.log('Conversation attachments passed: per-message image limits, binary and empty files, duplicate names, fork and in-memory restoration.')
