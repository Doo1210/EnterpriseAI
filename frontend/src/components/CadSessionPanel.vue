<script setup lang="ts">
import { computed, ref } from 'vue'
import { Box, Download, FolderOpen, Layers3, MessageSquare, Save, Scissors, X } from 'lucide-vue-next'
import { ElMessage, ElMessageBox } from 'element-plus'
import { usePlatformStore } from '@/stores/platform'
import { cadSampleName } from '@/stores/sessionExtensionSample'
import type { ConversationPermission } from '@/conversationPermission'
import { workspaceFolderPath, type DirectoryFile, type ResolvedWorkspaceDirectory } from '@/workspaceDirectory'
import { currentCad, drawingSummary, splitCad } from '@/sessionCad'
import EtDrawingCanvas from './EtDrawingCanvas.vue'

const props = defineProps<{
  conversationId?: string
  draftId?: string
  directory?: ResolvedWorkspaceDirectory
  host: 'local' | 'remote' | 'unavailable'
  permission: ConversationPermission
  canAsk: boolean
  canWrite: boolean
}>()
const emit = defineEmits<{ ask: [prompt: string] }>()
const platform = usePlatformStore()
const key = computed(() => platform.cadKey(props.conversationId ?? props.draftId))
const drawing = computed(() => platform.cadDrawings.get(key.value))
const choosing = ref(false)
const files = computed(() => props.directory?.files.filter(file => /\.dxf$/i.test(file.name)) ?? [])
const folders = computed(() => new Map(props.directory?.folders.map(folder => [folder.id, folder])))
const available = computed(() => props.directory && drawing.value && currentCad(drawing.value, files.value))
const layers = computed(() => [...new Set(drawing.value?.geometry.entities.map(item => item.layer))])
const view = computed(() => {
  const item = drawing.value
  if (!item) return
  const hidden = new Set(item.hidden)
  return { name: item.name, bounds: item.geometry.bounds, entities: item.geometry.entities.filter(entity => !hidden.has(entity.layer)) }
})
const selectionIds = computed(() => {
  const selected = new Set(drawing.value?.selection)
  return drawing.value?.geometry.entities.flatMap((entity, index) => selected.has(entity) ? [index + 1] : []) ?? []
})

function open(file?: DirectoryFile) {
  if (!props.directory) return
  try {
    platform.openCadDrawing(props.conversationId ?? props.draftId, file)
  } catch (error) { ElMessage.warning((error as Error).message) }
  choosing.value = false
}

function toggleLayer(layer: string) {
  const item = drawing.value
  if (!item) return
  item.hidden = item.hidden.includes(layer) ? item.hidden.filter(name => name !== layer) : [...item.hidden, layer]
  item.selection = []
}

function split() {
  const item = drawing.value
  if (!item?.selection.length || !props.canWrite || !available.value) return
  item.output = splitCad(item, item.selection)
}

async function discard() {
  const item = drawing.value
  if (!item?.output) return
  if (!item.output.savedId) {
    try {
      await ElMessageBox.confirm('已打开的图纸和选区将保留。', '放弃未保存的拆分结果？', { confirmButtonText: '放弃', cancelButtonText: '取消' })
    } catch { return }
  }
  delete item.output
}

function save() {
  if (!props.canWrite || !available.value || !drawing.value?.output) return
  const name = drawing.value.output.name.trim()
  if (!/\.dxf$/i.test(name)) return ElMessage.warning('请使用 .dxf 文件名。')
  if (!platform.saveCadOutput(props.conversationId, props.directory, props.permission, props.draftId)) {
    return ElMessage.warning('无法保存，请检查重名文件、文件名、目录权限和剩余空间。')
  }
  ElMessage.success('已保存到当前工作目录')
}

function download() {
  if (!props.canWrite || !available.value || !drawing.value?.output) return
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([drawing.value.output.content], { type: 'application/dxf' }))
  link.download = drawing.value.output.name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

function ask() {
  if (!drawing.value || !props.canAsk || props.host === 'unavailable' || !available.value) return
  if (props.host === 'remote') emit('ask', '请分析工作目录中的 ' + drawing.value.name + '，列出图层和图元数量。')
  else emit('ask', drawing.value.selection.length ? '请分析当前图纸中框选的图元。' : '请分析当前图纸，列出图层和图元数量。')
}
</script>

<template>
  <section class="cad-session" aria-label="CAD 图纸查看器">
    <div v-if="!directory" class="cad-empty">当前工作目录不可用，请检查目录和编辑权限。</div>
    <div v-else-if="!drawing || choosing || !available" class="cad-empty">
      <Box :size="38" :stroke-width="1.4" aria-hidden="true" />
      <h2>打开 CAD 图纸</h2>
      <p v-if="drawing && !available">原图已变更或无法访问，请重新选择。</p>
      <p v-else>从当前工作目录选择文本 DXF 文件</p>
      <div class="file-list">
        <button v-for="file in files" :key="file.id" type="button" @click="open(file)">
          <FolderOpen :size="18" />
          <span>{{ file.name }}<small>{{ [directory.label, ...workspaceFolderPath(folders, file.folderId)].join(' / ') }}</small></span>
        </button>
      </div>
      <button type="button" class="primary" @click="open(files.find(file => file.name === cadSampleName))">打开示例图纸</button>
      <button class="theme-secondary" v-if="drawing?.output && !available" type="button" @click="discard">放弃原拆分结果</button>
      <button class="theme-secondary" v-if="drawing && available" type="button" @click="choosing = false">返回当前图纸</button>
    </div>
    <template v-else-if="view">
      <header>
        <Box :size="17" /><strong :title="drawing.name">{{ drawing.name }}</strong><small>V{{ drawing.version }}</small>
        <button class="theme-secondary" type="button" @click="choosing = true"><FolderOpen :size="15" />切换图纸</button>
      </header>
      <EtDrawingCanvas class="cad-canvas" preview-only :drawing="view" :selection="drawing.selection" :loading="false" @select="drawing.selection = $event" />
      <div class="cad-layers">
        <span><Layers3 :size="14" />图层</span>
        <label v-for="layer in layers" :key="layer">
          <input type="checkbox" :checked="!drawing.hidden.includes(layer)" @change="toggleLayer(layer)" />{{ layer }}
        </label>
      </div>
      <div class="cad-info">
        <span>{{ drawing.selection.length ? '选区' : '全图' }} · {{ drawingSummary(drawing.selection.length ? drawing.selection : drawing.geometry.entities) }}</span>
        <span v-if="selectionIds.length">图元编号 {{ selectionIds.slice(0, 16).join('、') }}{{ selectionIds.length > 16 ? '…' : '' }}</span>
        <span v-if="drawing.geometry.skipped">有 {{ drawing.geometry.skipped }} 个图元未纳入预览和拆分。</span>
        <span v-if="host === 'remote'">共享助理无法读取侧栏选区。请指定工作目录中的文件名和图元编号。</span>
        <span v-if="host === 'unavailable'">当前助理未开启 CAD，仅支持手动看图和操作。</span>
        <span v-if="!canWrite">当前会话不可写入，无法拆分和导出。</span>
      </div>
      <div class="cad-actions">
        <button type="button" class="primary" :disabled="!canAsk || host === 'unavailable' || (host === 'remote' && !drawing.fileId)" @click="ask">
          <MessageSquare :size="15" />{{ drawing.selection.length && host === 'local' ? '询问选区' : '询问图纸' }}
        </button>
        <button class="theme-secondary" type="button" :disabled="!canWrite || !drawing.selection.length || !!drawing.output" @click="split">
          <Scissors :size="15" />拆分选区
        </button>
        <button class="theme-secondary" v-if="drawing.selection.length" type="button" @click="drawing.selection = []">清除选区</button>
      </div>
      <div v-if="drawing.output" class="cad-output">
        <input v-model="drawing.output.name" aria-label="拆分文件名" :disabled="!!drawing.output.savedId" />
        <div class="cad-actions">
          <button class="theme-secondary" type="button" :disabled="!canWrite || !!drawing.output.savedId" @click="save">
            <Save :size="15" />{{ drawing.output.savedId ? '已保存' : '保存到工作目录' }}
          </button>
          <button class="theme-secondary" type="button" :disabled="!canWrite" @click="download"><Download :size="15" />下载 DXF</button>
          <button type="button" aria-label="关闭拆分结果" @click="discard"><X :size="15" /></button>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
.cad-session { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 12px; padding: 14px; overflow: auto; font-size: 13px; }
.cad-session button, header, .cad-actions, .cad-layers, .cad-layers :is(label,span) { display: flex; align-items: center; gap: 7px; }
header, .cad-actions, .cad-layers { flex-wrap: wrap; }
header strong { flex: 1; min-width: 64px; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
header small { color: var(--muted); font-variant-numeric: tabular-nums; }
.cad-session button { min-height: 32px; border-radius: 8px; padding: 6px 10px; border: 1px solid var(--line); background: var(--surface); color: var(--text); font: inherit; }
.cad-session button:not(.theme-secondary):enabled:hover { background: var(--surface-hover); border-color: var(--line-strong); }
.cad-session button.primary { background: #354a78; border-color: transparent; color: white; }
.cad-session button.primary:enabled:hover { background: #263e71; }
.cad-session button:disabled { opacity: .45; cursor: not-allowed; }
.cad-empty { display: flex; flex-direction: column; align-items: center; gap: 12px; width: min(360px, 100%); margin: auto; text-align: center; color: var(--muted); }
.cad-empty h2, .cad-empty p { margin: 0; }
.cad-empty h2 { color: var(--text); font-size: 18px; }
.file-list { width: 100%; display: grid; gap: 6px; max-height: 280px; overflow: auto; }
.file-list button { padding: 12px; text-align: left; gap: 12px; overflow-wrap: anywhere; min-width: 0; }
.file-list small { display: block; margin-top: 4px; color: var(--muted); }
.cad-canvas { flex: 1 0 300px; }
.cad-layers { gap: 6px 12px; font-size: 12px; max-height: 100px; overflow: auto; }
.cad-layers label { cursor: pointer; overflow-wrap: anywhere; }
.cad-layers input { margin: 0; }
.cad-info, .cad-output { display: grid; gap: 6px; color: var(--muted); line-height: 1.6; overflow-wrap: anywhere; }
.cad-output { padding-top: 12px; border-top: 1px solid var(--line); }
.cad-output input { padding: 8px; min-width: 0; border: 1px solid var(--line); border-radius: 8px; color: var(--text); background: var(--surface); }
</style>
