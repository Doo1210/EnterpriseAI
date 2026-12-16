<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { CheckCircle2, FolderPlus, X } from 'lucide-vue-next'
import WorkspaceDialog from './WorkspaceDialog.vue'
import WorkspaceTransferTree from './WorkspaceTransferTree.vue'
import { usePlatformStore } from '@/stores/platform'
import { useSharedWorkspacesStore } from '@/stores/sharedWorkspaces'
import { usePersonalAutomationsStore } from '@/stores/personalAutomations'
import { workspaceDirectoryKey, workspaceDirectoryLocation, workspaceFolderTree, type WorkspaceDirectory } from '@/workspaceDirectory'
import { transferKey, type TransferItem, type TransferRequest, type TransferResult } from '@/workspaceTransfer'

const props = defineProps<{
  initial?: { action: 'copy' | 'move'; items: TransferItem[]; directory: WorkspaceDirectory }
  chat?: TransferRequest['chat']
}>()
const emit = defineEmits<{ close: []; copied: [fileIds: string[]] }>()
const router = useRouter()
const platform = usePlatformStore()
const shared = useSharedWorkspacesStore()
const automations = usePersonalAutomationsStore()
const userId = platform.currentUser.id
const action = ref(props.initial?.action ?? 'copy')
const items = ref<TransferItem[]>(props.initial?.items ?? [])
const origin = props.initial?.directory
const target = ref<WorkspaceDirectory | undefined>(origin?.spaceId && !shared.canEdit(origin.spaceId) ? {} : origin ?? props.chat?.root)
const step = ref<'source' | 'target' | 'confirm' | 'conflict' | 'result'>(props.chat ? 'source' : 'target')
const open = ref(true)
const creating = ref(false)
const folderName = ref('')
const folderError = ref('')
const attach = ref(true)
const conflicts = ref<string[]>([])
const results = ref<TransferResult[]>([])
const succeeded = computed(() => results.value.filter(item => item.status === 'done'))
const moving = computed(() => action.value === 'move')
const verb = computed(() => props.chat ? '添加' : moving.value ? '移动' : '复制')
const crossMove = computed(() => moving.value && !!target.value && items.value.some(item => item.spaceId !== target.value!.spaceId))
const directory = computed(() => target.value && platform.resolveConversationDirectory(target.value))
const sameParent = computed(() => moving.value && target.value && items.value.some(item => workspaceDirectoryKey(item) === workspaceDirectoryKey(target.value!)))
const insideSource = computed(() => {
  const dir = target.value
  if (!dir?.folderId) return false
  const folders = dir.spaceId ? shared.workspaces.find(space => space.id === dir.spaceId)?.folders ?? [] : platform.myFolders
  return items.value.some(item => item.kind === 'folder' && item.spaceId === dir.spaceId
    && workspaceFolderTree(folders, item.id).has(dir.folderId!))
})
const canWrite = computed(() => !!directory.value && !!target.value && userId === platform.currentUser.id
  && !insideSource.value
  && (!props.chat || shared.canCopyIntoChat(props.chat, target.value)))
const title = computed(() => ({
  source: '工作空间文件', target: props.chat ? '添加到工作目录' : verb.value + '到',
  confirm: '确认跨空间移动', conflict: '目标目录已有同名项目', result: verb.value + '结果',
})[step.value])
const context = computed(() => {
  if (step.value === 'source') return '可多选。所选文件会保存到工作目录，与原件互不影响。'
  if (step.value === 'result') return directory.value?.path
  if (items.value.length === 1) return items.value[0]?.name
  const folders = items.value.filter(item => item.kind === 'folder').length
  return '已选择 ' + [items.value.length > folders ? (items.value.length - folders) + ' 个文件' : '', folders ? folders + ' 个文件夹' : ''].filter(Boolean).join('、')
})
const impact = computed(() => {
  if (!origin || !crossMove.value) return ''
  const folders = origin.spaceId ? shared.workspaces.find(s => s.id === origin.spaceId)?.folders ?? [] : platform.myFolders
  const affected = new Set<string>()
  for (const item of items.value) {
    if (item.kind === 'folder') for (const id of workspaceFolderTree(folders, item.id)) affected.add(id)
  }
  const bound = (dir?: WorkspaceDirectory) => dir?.spaceId === origin.spaceId && !!dir?.folderId && affected.has(dir.folderId)
  const chats = platform.personalConversations.filter(chat => bound(chat.directory))
  const tasks = automations.tasks.filter(task => task.target === 'session' ? chats.some(chat => chat.id === task.sessionId) : bound(task.directory))
  return chats.length || tasks.length ? '你的 ' + chats.length + ' 条会话、' + tasks.length + ' 个自动化任务将失去原工作目录。' : ''
})
watch(open, value => { if (!value) emit('close') })
watch(target, () => {
  creating.value = false
  folderName.value = ''
  folderError.value = ''
})
watch(() => platform.currentUser.id, () => emit('close'))

function createFolder() {
  const dir = target.value
  if (!dir || !canWrite.value) return
  const name = folderName.value.trim()
  let id: string | undefined
  if (dir.spaceId === undefined) id = platform.createWorkspaceFolder(name, dir.folderId)?.id
  else if (shared.createFolder(dir.spaceId, name, dir.folderId)) {
    id = shared.workspaces.find(space => space.id === dir.spaceId)?.folders.find(folder => folder.name === name && folder.parentId === dir.folderId)?.id
  }
  if (!id) {
    folderError.value = '创建失败，请检查名称、重名及编辑权限。'
    return
  }
  target.value = { spaceId: dir.spaceId, folderId: id }
}

function perform(conflict?: TransferRequest['conflict']) {
  if (!target.value || !items.value.length || sameParent.value || !canWrite.value) return
  if (crossMove.value && step.value === 'target') {
    step.value = 'confirm'
    return
  }
  const outcome = shared.transferEntries({
    userId, action: action.value, items: items.value, target: target.value, conflict,
    confirmedMove: crossMove.value, chat: props.chat,
  })
  if (outcome.conflicts.length) {
    conflicts.value = outcome.conflicts
    step.value = 'conflict'
    return
  }
  results.value = outcome.results
  if (props.chat && succeeded.value.length) {
    if (attach.value) emit('copied', succeeded.value.flatMap(result => result.fileIds))
    if (succeeded.value.length === items.value.length) {
      ElMessage.success('已添加到「' + directory.value?.label + '」')
      emit('close')
      return
    }
  }
  step.value = 'result'
}

function visitDestination() {
  if (!target.value || !directory.value) return
  void router.push(workspaceDirectoryLocation(target.value))
  emit('close')
}
</script>

<template>
  <WorkspaceDialog v-model="open" :title="title" :context="context" :width="532">
    <section class="transfer-body">
      <template v-if="step === 'source' || step === 'target'">
        <WorkspaceTransferTree :key="step" v-model:items="items" v-model:target="target" :source="step === 'source'"
          :root="step === 'target' ? chat?.root : undefined" :moving="moving" />
        <template v-if="step === 'source'">
          <div class="selection">
            <span aria-live="polite">已选 {{ items.length }} 个文件</span>
            <button v-for="item in items" :key="transferKey(item)" type="button" :aria-label="'取消选择 ' + item.name"
              @click="items = items.filter(entry => entry !== item)">{{ item.name }} <X :size="13" /></button>
          </div>
        </template>
        <template v-else>
          <div class="path-row">
            <span>目标位置</span><strong>{{ directory?.path ?? (target ? '目录不可用' : '请选择目标目录') }}</strong>
            <el-button v-if="!creating" :disabled="!canWrite" :icon="FolderPlus" text type="primary" @click="creating = true">新建文件夹</el-button>
          </div>
          <form v-if="creating" class="new-folder" @submit.prevent="createFolder">
            <el-input v-model="folderName" autofocus clearable aria-label="新文件夹名称" placeholder="输入文件夹名称" @input="folderError = ''" />
            <el-button native-type="submit" :disabled="!folderName.trim() || !canWrite">创建</el-button>
            <el-button text @click="creating = false; folderError = ''">取消</el-button>
          </form>
          <p v-if="folderError" class="error" role="alert">{{ folderError }}</p>
          <p v-if="insideSource" class="error">不能放入自身或子目录，请重新选择来源或目标。</p>
          <p v-else-if="target && !canWrite" class="error">目标目录不可用或已失去写入权限，请重新选择。</p>
          <p v-else-if="sameParent" class="hint">请选择其他目录，或在此处新建文件夹。</p>
          <p v-else-if="target?.spaceId" class="warning">保存到此处的内容对该共享空间的成员可见。</p>
          <p v-else-if="target && !moving" class="hint">{{ chat ? '保存到此处的内容仅自己可见。' : '副本仅自己可见，与原件独立保存。' }}</p>
          <label v-if="chat" class="attach"><input v-model="attach" type="checkbox" />在当前消息中引用所选文件</label>
        </template>
      </template>
      <template v-else-if="step === 'confirm'">
        <p>移动到「{{ directory?.path }}」后，原位置将不再保留这些内容。</p>
        <p class="warning">{{ target?.spaceId ? '目标空间成员将能看到这些内容，原位置的访问权限不会随之转移。' : '移动后仅自己可见，原共享空间的其他成员将无法继续访问。' }}</p>
        <p>原有文件引用可能失效，关联会话和自动化任务不会随目录迁移。{{ impact }}</p>
      </template>
      <template v-else-if="step === 'conflict'">
        <p>以下 {{ conflicts.length }} 个项目与目标目录或本次选择中的其他项目重名。</p>
        <ul><li v-for="(name, i) in conflicts" :key="i">{{ name }}</li></ul>
        <p class="hint">选择「保留两者」将自动为{{ chat ? '新添加的项目' : moving ? '移入的项目' : '副本' }}重命名，不覆盖文件或合并文件夹。选择「跳过」只处理其余项目。</p>
      </template>
      <template v-else>
        <div class="summary" role="status">
          <CheckCircle2 v-if="succeeded.length" :size="18" />
          已{{ verb }} {{ succeeded.length }} 项，跳过 {{ results.filter(item => item.status === 'skipped').length }} 项，失败 {{ results.filter(item => item.status === 'failed').length }} 项
        </div>
        <ul><li v-for="(item, index) in results" :key="index" :class="{ error: item.status === 'failed' }">
          <span>{{ item.name }}</span>
          <span>{{ item.status === 'done' ? item.name === item.detail ? '已' + verb : '→ ' + item.detail : item.detail }}</span>
        </li></ul>
      </template>
    </section>
    <template #footer>
      <template v-if="step === 'result'">
        <el-button @click="emit('close')">完成</el-button>
        <el-button v-if="!chat && succeeded.length" type="primary" :disabled="!directory" @click="visitDestination">查看目标目录</el-button>
      </template>
      <template v-else>
        <el-button v-if="chat && step === 'target'" @click="step = 'source'">上一步</el-button>
        <el-button @click="emit('close')">取消</el-button>
        <el-button v-if="step === 'source'" type="primary" :disabled="!items.length" @click="step = 'target'">下一步</el-button>
        <template v-else-if="step === 'conflict'">
          <el-button :disabled="!canWrite" @click="perform('skip')">跳过</el-button>
          <el-button type="primary" :disabled="!canWrite" @click="perform('keep')">保留两者</el-button>
        </template>
        <template v-else-if="step === 'confirm'">
          <el-button @click="action = 'copy'; step = 'target'">改为复制</el-button>
          <el-button type="primary" :disabled="!canWrite" @click="perform()">确认移动</el-button>
        </template>
        <el-button v-else type="primary" :disabled="!canWrite || !!sameParent || creating" @click="perform()">{{ verb }}到此处</el-button>
      </template>
    </template>
  </WorkspaceDialog>
</template>

<style scoped>
.transfer-body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; font-size: 13px; line-height: 1.6; overflow-wrap: anywhere; }
.transfer-body p { margin: 0; }
.path-row, .new-folder, .summary, .selection, .attach { display: flex; gap: 7px; align-items: center; flex-wrap: wrap; }
.path-row > span, .hint { color: var(--muted); }
.path-row strong { flex: 1 1 130px; font-weight: 500; }
.path-row .el-button { padding-inline: 3px; }
.new-folder .el-input { flex: 1 1 120px; }
.new-folder .el-button { margin: 0; }
.attach { flex-wrap: nowrap; cursor: pointer; }
.attach input { margin: 0; accent-color: var(--accent); }
.selection { max-height: 86px; overflow: auto; }
.selection button { display: flex; align-items: center; gap: 5px; background: var(--surface-muted); color: var(--text); border-radius: 6px; padding: 4px 7px; border: 1px solid var(--line); font: inherit; overflow-wrap: anywhere; max-width: 100%; }
.selection button svg { flex: none; }
.error { color: var(--el-color-danger-dark-2); }
.warning { color: var(--el-color-warning-dark-2); background: var(--el-color-warning-light-9); padding: 8px 10px; border-radius: 6px; }
.summary svg { color: var(--el-color-success-dark-2); }
.transfer-body ul { list-style: none; margin: 0; padding: 0; }
.transfer-body li { display: flex; justify-content: space-between; gap: 14px; padding: 7px 0; border-bottom: 1px solid var(--line); }
.transfer-body li span:last-child { text-align: right; }
</style>
