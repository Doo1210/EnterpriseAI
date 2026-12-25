<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { CircleAlert, FileArchive, UploadCloud, X } from 'lucide-vue-next'
import FilterTabs from './FilterTabs.vue'
import WorkspaceTransferTree from './WorkspaceTransferTree.vue'
import { usePlatformStore } from '@/stores/platform'
import { useDevelopmentStore } from '@/stores/development'
import { readSourceZip, suggestedProjectName } from '@/pluginProjects'
import { copyWorkspaceFile, workspaceFile } from '@/projectTransfer'
import type { TransferItem } from '@/workspaceTransfer'

const store = useDevelopmentStore()
const studio = store.forMember(usePlatformStore().currentUser.id)
const emit = defineEmits<{ change: [] }>()
const tabs = [{ value: 'zip', label: '本机上传' }, { value: 'workspace', label: '工作空间' }] as const
const mode = ref<'zip' | 'workspace'>('zip')
const selected = ref<TransferItem[]>([])
const archive = shallowRef<File>()
const unpacked = shallowRef<Awaited<ReturnType<typeof readSourceZip>>>()
const error = ref('')
const dragging = ref(false)
const reading = ref(false)
const picker = ref<HTMLInputElement>()
const name = ref('')
const duplicate = computed(() => studio.projects.some(p => p.name === name.value.trim()))
const ready = computed(() => !!unpacked.value && !!name.value.trim() && !duplicate.value && !reading.value)

async function selectFile(files: File[] = []) {
  emit('change')
  const file = files[0]
  archive.value = file
  unpacked.value = undefined
  reading.value = dragging.value = false
  error.value = ''
  if (picker.value) picker.value.value = ''
  if (!file) return
  if (files.length !== 1 || !/\.zip$/i.test(file.name)) {
    error.value = '请选择一个 ZIP 格式的源码包。'
    return
  }
  reading.value = true
  try {
    const data = await readSourceZip(file)
    if (archive.value !== file) return
    unpacked.value = data
    name.value = suggestedProjectName(data.info.name, studio.projects)
  } catch (e) {
    if (archive.value === file) error.value = e instanceof Error && /[\u4e00-\u9fa5]/.test(e.message)
      ? e.message : '压缩包读取失败，请检查文件格式。'
  } finally {
    if (archive.value === file) reading.value = false
  }
}
function selectWorkspace(items: TransferItem[]) {
  selected.value = items.slice(-1)
  const item = selected.value[0]
  try { void selectFile(item ? [copyWorkspaceFile(item)] : []) }
  catch (e) { void selectFile(); error.value = (e as Error).message }
}
function openProject() {
  const data = unpacked.value
  if (!data || !ready.value) return
  if (mode.value === 'workspace' && !workspaceFile(selected.value[0])) throw Error('源码包已失效，请重新选择。')
  return store.addProject({ ...data.info, name: name.value.trim() }, data)
}
defineExpose({ ready, openProject })
</script>

<template>
  <div class="sources">
    <FilterTabs v-model="mode" :options="tabs" label="项目来源" @update:model-value="selected = []; selectFile()" />
    <div v-if="mode === 'zip'">
      <input ref="picker" type="file" accept=".zip" hidden aria-label="选择源码 ZIP 文件"
        @change="selectFile(Array.from(($event.target as HTMLInputElement).files ?? []))" />
      <div class="drop" :class="{ dragging }" @dragover.prevent="dragging = true" @dragleave.prevent="dragging = false"
        @drop.prevent="selectFile(Array.from($event.dataTransfer?.files ?? []))">
        <button type="button" class="choose" :aria-label="archive ? '更换源码 ZIP 文件' : '选择源码 ZIP 文件'" @click="picker?.click()">
          <template v-if="archive">
            <FileArchive :size="23" />
            <b>{{ archive.name }}</b><span>点击更换</span>
          </template>
          <template v-else>
            <UploadCloud :size="26" />
            <b>拖放源码 ZIP 到这里，或<em>选择文件</em></b>
            <span>包含 manifest.json 的源码包，最大 2 MB</span>
          </template>
        </button>
        <button v-if="archive" type="button" class="icon-button" aria-label="移除文件" @click="selectFile()"><X :size="16" /></button>
      </div>
    </div>
    <template v-else>
      <p>选择一个包含 manifest.json 的源码 ZIP。导入后原包保留，项目独立保存。</p>
      <WorkspaceTransferTree source :moving="false" :items="selected" @update:items="selectWorkspace" />
    </template>
    <p v-if="reading">正在读取源码包…</p>
    <p v-if="error" class="form-error" role="alert"><CircleAlert :size="15" />{{ error }}</p>
    <div v-if="unpacked">
      <label class="field-title" for="import-project-name">项目名称</label>
      <el-input id="import-project-name" v-model="name" maxlength="24" aria-label="项目名称" show-word-limit @input="emit('change')" />
      <p v-if="duplicate" class="form-error" role="alert">项目名称已存在，请换一个名称。</p>
      <p v-else class="hint">已识别 {{ Object.keys(unpacked.source).length }} 个文件，将在个人项目空间创建独立项目。</p>
    </div>
  </div>
</template>

<style scoped>
.sources { display:grid; grid-template-columns:minmax(0,1fr); gap:14px; }
p { margin:0; color:var(--muted); }
.drop { position:relative; border:1px dashed var(--line-strong); border-radius:10px; background:var(--surface-subtle); }
.drop:hover,.drop.dragging { border-color:var(--accent); background:var(--soft); }
.choose { width:100%; padding:24px 28px; border:none; background:none; display:grid; grid-template-columns:minmax(0,1fr); justify-items:center; gap:5px; color:var(--muted); font-size:12px; }
.choose > * { pointer-events:none; }
.choose svg { color:var(--accent); margin-bottom:4px; }
b { color:var(--text); font-weight:550; font-size:14px; overflow-wrap:anywhere; }
em { color:var(--accent); font-style:normal; }
.icon-button { position:absolute; top:4px; right:4px; }
</style>
