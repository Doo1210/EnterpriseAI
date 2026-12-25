<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Copy, Download, FileInput, FilePlus2, FolderInput, FolderPlus, Link2, MessageSquarePlus, Pencil, Trash2, Upload } from 'lucide-vue-next'
import ConversationListOverlay, { type ListAction } from './ConversationListOverlay.vue'
import ProjectWorkspacePicker from './ProjectWorkspacePicker.vue'
import type { Project } from '@/stores/development'
import { codingFileName } from '@/stores/codingWorkbench'
import { addFiles, changeEntry, createEntry, downloadEntry, parentOf, relativeTo, suggestCopy, under } from '@/projectFiles'
import { copyWorkspaceFile } from '@/projectTransfer'
import type { TransferItem } from '@/workspaceTransfer'
import './projectDialogs.css'

const { project } = defineProps<{ project: Project }>()
const emit = defineEmits<{ open: [path: string]; attach: [path: string] }>()
const opened = defineModel<string>({ required: true })
const overlay = ref<InstanceType<typeof ConversationListOverlay>>()
const picker = ref<InstanceType<typeof ProjectWorkspacePicker>>()
const input = ref<HTMLInputElement>()
const actions = {
  file: { title: '新建文件', icon: FilePlus2, ok: '创建' },
  folder: { title: '新建文件夹', icon: FolderPlus, ok: '创建' },
  rename: { title: '重命名', icon: Pencil, ok: '保存' },
  move: { title: '移动到', icon: FolderInput, ok: '移动' },
  copy: { title: '创建副本', icon: Copy, ok: '创建副本' },
  remove: { title: '删除', icon: Trash2, ok: '删除' },
}
const operation = ref<keyof typeof actions>('file')
const origin = ref('')
const isFolder = ref(false)
const parent = ref('')
const visible = ref(false)
const value = ref('')
const error = ref('')
const action = computed(() => actions[operation.value])
const field = computed(() => (isFolder.value ? '文件夹' : '文件') + (operation.value === 'rename' ? '名称' : '路径'))
const affected = computed(() => Object.keys(project.source).filter(path => under(path, origin.value)).length)
function edit(mode: keyof typeof actions, path = '', folder = false) {
  operation.value = mode
  isFolder.value = mode === 'folder' || (mode !== 'file' && folder)
  origin.value = path
  value.value = mode === 'file' || mode === 'folder' ? relativeTo(path, '')
    : mode === 'rename' ? codingFileName(path) : mode === 'copy' ? suggestCopy(project, path, folder) : path
  error.value = ''
  visible.value = true
}
function confirm() {
  const mode = operation.value
  const name = value.value.trim()
  try {
    if (mode === 'rename' && (!name || name.includes('/'))) throw Error('请填写名称，修改路径请使用「移动到」。')
    const path = mode === 'rename' ? relativeTo(parentOf(origin.value), name) : name
    if (mode === 'file' || mode === 'folder') createEntry(project, path, isFolder.value)
    else if (mode === 'remove') changeEntry(project, origin.value, '')
    else {
      if (!path) throw Error('请填写目标路径。')
      changeEntry(project, origin.value, path, mode === 'copy')
    }
    if (mode !== 'remove' && !isFolder.value) emit('open', path)
    visible.value = false
  } catch (e) { error.value = (e as Error).message }
}
async function upload(source: TransferItem[] | FileList | null) {
  if (!source?.length) return
  try {
    const files = Array.isArray(source) ? source.map(copyWorkspaceFile) : Array.from(source)
    const dir = parent.value
    await addFiles(project, dir, files)
    ElMessage.success('已添加 ' + files.length + ' 个文件到「' + (dir || project.name) + '」')
  } catch (e) { ElMessage.warning((e as Error).message) }
  finally { if (input.value) input.value.value = '' }
}
async function copyPath(path: string) {
  try {
    await navigator.clipboard.writeText(path)
    ElMessage.success('已复制相对路径')
  } catch { ElMessage.warning('复制失败，请检查剪贴板权限') }
}
function menu(event: MouseEvent, path = '', folder = true) {
  const entries: ListAction[] = []
  if (folder) {
    if (path) entries.push(
      { title: '新建文件', icon: FilePlus2, run: () => edit('file', path) },
      { title: '新建文件夹', icon: FolderPlus, run: () => edit('folder', path) },
    )
    entries.push(
      { title: '上传文件', icon: Upload, separate: !!path, run: () => { parent.value = path; input.value?.click() } },
      { title: '从工作空间复制', icon: FileInput, run: () => { parent.value = path; picker.value?.open() } },
    )
  } else {
    entries.push(
      { title: '添加到对话', icon: MessageSquarePlus, run: () => emit('attach', path) },
      { title: '下载文件', icon: Download, run: () => downloadEntry(project, path) },
    )
  }
  if (path) {
    for (const mode of ['rename', 'move', 'copy'] as const)
      entries.push({ ...actions[mode], separate: mode === 'rename', run: () => edit(mode, path, folder) })
    entries.push(
      { title: '复制相对路径', icon: Link2, run: () => copyPath(path) },
      { title: '删除', icon: Trash2, danger: true, separate: true, run: () => edit('remove', path, folder) },
    )
  }
  overlay.value?.menu(event, path || '/', entries)
}
defineExpose({ menu, edit })
</script>

<template>
  <ConversationListOverlay ref="overlay" v-model="opened" />
  <input ref="input" type="file" hidden multiple aria-label="上传项目文件" @change="upload(input?.files ?? null)" />
  <ProjectWorkspacePicker ref="picker" :destination="parent ? relativeTo(project.name, parent) : project.name" @select="upload" />
  <el-dialog v-model="visible" :title="action.title" class="project-dialog" align-center append-to-body destroy-on-close width="min(440px,94vw)">
    <template #header="{ titleId }">
      <h2 :id="titleId" class="dialog-title" :class="{ danger: operation === 'remove' }">
        <component :is="action.icon" :size="18" />{{ action.title }}
      </h2>
    </template>
    <template v-if="operation === 'remove'">
      <strong>确定删除「{{ origin }}」？</strong>
      <p>将从当前项目中删除{{ isFolder ? '此文件夹和其中的 ' + affected + ' 个文件' : '此文件' }}，未保存的修改也会丢失。</p>
    </template>
    <template v-else>
      <label>
        <span class="field-title">{{ field }}</span>
        <el-input v-model="value" :placeholder="isFolder ? '例如 src/utils' : '例如 src/utils.ts'" maxlength="256"
          :aria-label="field" autofocus @input="error = ''" @keydown.enter.prevent="!$event.isComposing && confirm()" />
      </label>
      <p class="hint">{{ operation === 'rename' ? '所在目录 · ' + (parentOf(origin) || project.name) : '相对于「' + project.name + '」的根目录，缺少的文件夹将自动创建。' }}</p>
    </template>
    <p v-if="error" class="form-error" role="alert">{{ error }}</p>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button :type="operation === 'remove' ? 'danger' : 'primary'" :disabled="!value.trim()" @click="confirm">{{ action.ok }}</el-button>
    </template>
  </el-dialog>
</template>
