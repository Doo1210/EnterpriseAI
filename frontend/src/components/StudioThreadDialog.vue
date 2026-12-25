<script setup lang="ts">
import { h, onUnmounted, ref, shallowRef } from 'vue'
import { Archive, Pencil, Sparkles } from 'lucide-vue-next'
import { ElMessage, ElMessageBox } from 'element-plus'
import { codingDiff } from '@/stores/codingWorkbench'
import {
  archiveThread, closeThread, displayPath, proposalStatus, threadName, threadStatus,
  type Project, type Thread, type ThreadAction,
} from '@/stores/development'
import './projectDialogs.css'

const { project } = defineProps<{ project: Project }>()
const emit = defineEmits<{ resume: [id: number] }>()
const target = shallowRef<Thread>()
const editing = ref(false)
const visible = ref(false)
const name = ref('')
const input = ref<HTMLInputElement>()
let toast: ReturnType<typeof ElMessage> | undefined
onUnmounted(() => toast?.close())

function restore(thread: Thread) {
  const id = project.threads.indexOf(thread)
  if (id < 0 || !thread.archivedAt) return
  thread.archivedAt = undefined
  toast?.close()
  emit('resume', id)
  ElMessage.success('已取消归档')
}
function confirm() {
  const thread = target.value
  if (!thread) return
  if (editing.value) {
    if (!name.value.trim()) return
    thread.title = name.value.trim()
  } else restore(thread)
  visible.value = false
}
async function open(command: ThreadAction, id: number) {
  const thread = project.threads[id]
  if (!thread) return
  if (command === 'read' || command === 'rename') {
    editing.value = command === 'rename'
    target.value = thread
    name.value = threadName(thread)
    visible.value = true
    return
  }
  if (command === 'restore') return restore(thread)
  if (command === 'delete') {
    const confirmed = await ElMessageBox.confirm('将移除「' + threadName(thread).slice(0, 40) + '」的消息、草稿和未应用的建议。已编辑的文件保留。', '删除开发会话', {
      confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning',
    }).then(() => true).catch(() => false)
    const index = project.threads.indexOf(thread)
    if (confirmed && index >= 0) closeThread(project, index, true)
    return
  }
  if (thread.archivedAt) return
  if (command === 'pin') {
    thread.pinned = !thread.pinned
    return
  }
  if (command === 'unread') {
    thread.unread = !thread.unread
    return
  }
  if (thread.running || threadStatus(thread).state === 'waiting') {
    const message = thread.running
      ? '归档会停止正在处理的请求，未完成的输入将保留为草稿。取消归档后需要重新发送。'
      : '这条会话还有待处理的内容。归档后只能查看，取消归档后可继续处理。项目文件保持不变。'
    const confirmed = await ElMessageBox.confirm(message, '归档会话', {
      confirmButtonText: thread.running ? '停止并归档' : '归档', cancelButtonText: '取消',
    }).then(() => true).catch(() => false)
    if (!confirmed) return
  }
  const index = project.threads.indexOf(thread)
  if (index < 0) return
  archiveThread(project, index)
  toast?.close()
  toast = ElMessage({
    type: 'success', duration: 4500,
    message: h('span', ['会话已归档', h('button', { class: 'undo-archive', onClick: () => restore(thread) }, '撤销')]),
  })
}
defineExpose({ open })
</script>

<template>
  <el-dialog v-model="visible" class="project-dialog" append-to-body align-center destroy-on-close
    :width="editing ? 'min(420px, 94vw)' : 'min(660px, 94vw)'" @opened="input?.select()" @closed="target = undefined">
    <template #header="{ titleId }">
      <h2 :id="titleId" class="dialog-title">
        <component :is="editing ? Pencil : Archive" :size="18" />{{ editing ? '重命名会话' : '已归档会话' }}
      </h2>
    </template>
    <template v-if="editing">
      <label class="field-title" for="thread-title">会话名称</label>
      <el-input id="thread-title" ref="input" v-model="name" aria-label="会话名称" placeholder="输入会话名称"
        @keydown.enter.prevent="!$event.isComposing && confirm()" />
      <p v-if="!name.trim()" class="form-error">会话名称不能为空</p>
    </template>
    <div v-else-if="target?.archivedAt" class="transcript">
      <h3>{{ threadName(target) }}</h3>
      <div class="hint">归档于 {{ new Date(target.archivedAt).toLocaleString() }} · 只读</div>
      <article v-for="(message, i) in target.messages" :key="i">
        <div class="request">
          <details v-if="message.reference">
            <summary>{{ message.reference.path }} · {{ message.reference.start }}–{{ message.reference.end }}</summary>
            <pre>{{ message.reference.text }}</pre>
          </details>
          <div v-if="message.attachments?.length" class="hint">附件 · {{ message.attachments.map(file => file.name).join('、') }}</div>
          <div v-if="message.references?.length" class="hint">引用 · {{ message.references.map(file => file.name).join('、') }}</div>
          <p>{{ message.request }}</p>
        </div>
        <strong><Sparkles :size="14" />{{ message.mode || 'Agent' }} <span>{{ message.model }}</span></strong>
        <p>{{ message.answer }}</p>
        <div v-if="message.plan" class="hint">{{ message.plan.executed ? '计划已执行' : '计划待执行' }}</div>
        <details v-if="message.proposal" class="diff">
          <summary>{{ displayPath }} · {{ proposalStatus[message.proposal.status] }}</summary>
          <code v-for="(line, j) in codingDiff(message.proposal.before, message.proposal.after)" :key="j" :class="line.kind">{{ line.kind === 'added' ? '+ ' : line.kind === 'removed' ? '− ' : '  ' }}{{ line.text }}</code>
        </details>
      </article>
      <article v-if="target.input.trim() || target.context || target.attachments.length || target.attachedIds.length">
        <strong>未发送的草稿</strong>
        <div v-if="target.attachments.length" class="hint">附件 · {{ target.attachments.map(file => file.name).join('、') }}</div>
        <div v-if="target.attachedIds.length" class="hint">引用了 {{ target.attachedIds.length }} 个文件</div>
        <details v-if="target.context">
          <summary>{{ target.context.path }} · {{ target.context.start }}–{{ target.context.end }}</summary>
          <pre>{{ target.context.text }}</pre>
        </details>
        <p>{{ target.input }}</p>
      </article>
      <article v-else-if="!target.messages.length">这条会话还没有消息。</article>
    </div>
    <template #footer>
      <el-button @click="visible = false">{{ editing ? '取消' : '关闭' }}</el-button>
      <el-button type="primary" :disabled="editing && !name.trim()" @click="confirm">{{ editing ? '保存' : '取消归档' }}</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
:global(.undo-archive) { margin-left:14px; border:0; padding:0; color:var(--accent); background:transparent; font:inherit; }
.transcript { font-size:14px; line-height:1.75; color:var(--text); }
h3,p { margin:0; }
article { border-top:1px solid var(--line); margin-top:18px; padding-top:18px; }
.request { width:fit-content; max-width:94%; margin-left:auto; background:var(--surface-muted); border-radius:12px 12px 3px 12px; padding:10px 14px; }
strong { display:flex; gap:6px; align-items:center; margin-bottom:6px; font-size:13px; }
.request + strong { margin-top:16px; }
strong svg { color:var(--accent); }
strong span { color:var(--muted); font-size:12px; font-weight:400; }
p,pre,code { white-space:pre-wrap; overflow-wrap:anywhere; }
summary { cursor:pointer; font-size:13px; color:var(--text-secondary); }
.diff { margin-top:12px; border:1px solid var(--line); border-radius:8px; overflow:hidden; }
.diff summary { padding:8px 12px; background:var(--surface-muted); }
code { display:block; padding:0 12px; font-size:12px; }
.added { background:#e7f8ef; color:#11633e; }
.removed { background:#fff0ef; color:#953c43; }
</style>
