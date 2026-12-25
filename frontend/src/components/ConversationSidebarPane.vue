<script setup lang="ts">
import { computed } from 'vue'
import { Box, Clock, Compass, FileText, FolderOpen, Globe, Terminal } from 'lucide-vue-next'
import { usePlatformStore, type Conversation, type Message } from '@/stores/platform'
import type { ResolvedWorkspaceDirectory } from '@/workspaceDirectory'
import type { SidebarDebugExtension, SidebarTab } from './conversationSidebarLayout'
import PluginDebugBadge from './PluginDebugBadge.vue'
import { cadExtensionId } from '@/stores/sessionExtensionSample'
import EtSharedDrawingPreview from './EtSharedDrawingPreview.vue'
import ConversationFileTree from './ConversationFileTree.vue'
import ConversationMarkdown from './ConversationMarkdown.vue'
import ConversationSidebarBrowser from './ConversationSidebarBrowser.vue'
import ConversationSidebarTerminal from './ConversationSidebarTerminal.vue'

const props = defineProps<{
  tab: SidebarTab
  debugExtension?: SidebarDebugExtension
  webLink?: { url: string }
  activeFileId?: string
  conversation?: Conversation
  directory?: ResolvedWorkspaceDirectory
  canSave: boolean
  canReference: boolean
  tasks: { id: string; name: string; status: string }[]
}>()
const emit = defineEmits<{
  openTab: [tab: SidebarTab, replaceGuide?: boolean]
  reference: [id: string]
  editArtifact: [id: string]
}>()
const platform = usePlatformStore()
const tools = computed(() => [
  ...(props.debugExtension ? [{ id: props.debugExtension.tab, label: props.debugExtension.label, description: '', icon: Box }] : []),
  { id: 'files' as const, label: '工作区文件', description: '查看或引用当前工作目录的资料', icon: FolderOpen },
  ...platform.activeSessionExtensions.map(item => ({
    id: `extension:${item.id}` as const, label: item.name, description: '', icon: Box,
  })),
  { id: 'terminal' as const, label: '新建终端', description: '查看原型中的模拟命令输出', icon: Terminal },
  { id: 'browser' as const, label: '浏览器', description: '在侧栏尝试预览网页', icon: Globe },
  ...(props.tasks.length ? [{ id: 'tasks' as const, label: '关联自动化', description: '查看关联任务及其状态', icon: Clock }] : []),
])
const artifacts = computed(() => props.conversation?.messages.filter(message => message.artifactName) ?? [])
const activeFile = computed(() => props.tab.startsWith('file:')
  ? props.directory?.files.find(file => file.id === props.tab.slice(5)) : undefined)
const activeArtifact = computed(() => props.tab.startsWith('artifact:')
  ? artifacts.value.find(message => message.id === props.tab.slice(9)) : undefined)
const savedArtifact = computed(() => props.directory?.files.find(file => file.id === 'artifact-' + activeArtifact.value?.id))
const previewText = computed(() => activeFile.value?.content ?? savedArtifact.value?.content ?? activeArtifact.value?.artifactContent ?? activeArtifact.value?.text)
const cadArtifact = computed(() => {
  const message = activeArtifact.value
  if (!message || !/\.dxf$/i.test(artifactName(message) ?? '') || !platform.activeSessionExtensions.some(item => item.id === cadExtensionId)) return
  return { id: message.id, name: artifactName(message)!, type: 'text' as const, content: previewText.value ?? '' }
})
const markdown = computed(() => !!activeArtifact.value || !!activeFile.value?.name.toLowerCase().endsWith('.md'))

function artifactName(item: Message) {
  return props.directory?.files.find(file => file.id === 'artifact-' + item.id)?.name ?? item.artifactName
}

function downloadFile() {
  const file = activeFile.value
  if (!file) return
  const url = file.dataUrl ?? URL.createObjectURL(new Blob([file.content], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  if (!file.dataUrl) setTimeout(() => URL.revokeObjectURL(url), 1000)
}
</script>

<template>
  <div class="sidebar-body">
    <div v-if="tab === 'guide'" class="sidebar-guide">
      <Compass :size="52" :stroke-width="1.3" class="guide-icon" aria-hidden="true" />
      <div class="guide-tools">
        <button v-for="tool in tools" :key="tool.id" :data-tool="tool.id" type="button" :title="tool.description || tool.label" @click="emit('openTab', tool.id, true)">
          <component :is="tool.icon" :size="21" aria-hidden="true" />
          <span>{{ tool.label }}</span>
          <PluginDebugBadge v-if="tool.id === debugExtension?.tab" />
        </button>
      </div>
    </div>

    <p v-else-if="tab.startsWith('extension:')" class="preview-note">此扩展的侧栏界面尚未接入。</p>
    <div v-else-if="tab === 'files'">
      <ConversationFileTree v-if="directory" :directory="directory" :active-file-id="activeFileId" @open-file="emit('openTab', `file:${$event}`)" />
      <p v-else class="preview-note">工作目录不可用。</p>
      <div v-if="artifacts.length" class="sidebar-list">
        <h3>会话产物</h3>
        <button v-for="item in artifacts" :key="item.id" type="button" @click="emit('openTab', `artifact:${item.id}`)">
          <FileText :size="15" aria-hidden="true" />{{ artifactName(item) }}
        </button>
      </div>
    </div>

    <ConversationSidebarTerminal v-else-if="tab === 'terminal'" :directory="directory" />
    <ConversationSidebarBrowser v-else-if="tab === 'browser'" :web-link="webLink" />
    <section v-else-if="tab === 'tasks'" class="sidebar-list">
      <h3>关联自动化</h3>
      <RouterLink v-for="task in tasks" :key="task.id" :to="{ name: 'personal-automation-detail', params: { id: task.id } }">
        <Clock :size="15" aria-hidden="true" /><span>{{ task.name }}</span><small>{{ task.status }}</small>
      </RouterLink>
      <p v-if="!tasks.length" class="preview-note">当前会话暂无关联任务。</p>
    </section>

    <div v-else-if="activeFile || activeArtifact" class="document-preview">
      <div class="preview-bar">
        <h2>{{ activeFile?.name ?? savedArtifact?.name ?? activeArtifact?.artifactName }}</h2>
        <div class="preview-actions">
          <template v-if="activeFile">
            <el-button text size="small" @click="downloadFile">下载</el-button>
            <el-button v-if="canReference" text size="small" @click="emit('reference', activeFile.id)">引用到会话</el-button>
          </template>
          <el-button v-else-if="activeArtifact && canSave" text size="small" @click="emit('editArtifact', activeArtifact.id)">
            {{ savedArtifact ? '编辑已保存产物' : '编辑与保存' }}
          </el-button>
        </div>
      </div>
      <img v-if="activeFile?.type === 'image' && activeFile.dataUrl" class="preview-image" :src="activeFile.dataUrl" :alt="activeFile.name" />
      <EtSharedDrawingPreview v-else-if="cadArtifact" :file="cadArtifact" />
      <ConversationMarkdown v-else-if="markdown && previewText" class="preview-markdown" :text="previewText" />
      <pre v-else-if="previewText" class="preview-text">{{ previewText }}</pre>
      <p v-else class="preview-note">可下载后查看此文件。</p>
    </div>
    <p v-else class="preview-note">此文件已不可用。</p>
  </div>
</template>

<style scoped>
.sidebar-body { flex: 1; min-height: 0; overflow: auto; }
.sidebar-guide { display: flex; flex-direction: column; justify-content: safe center; align-items: center; min-height: 100%; gap: 20px; padding: 18px clamp(12px, 4cqi, 24px); }
.guide-icon { flex: none; color: color-mix(in srgb, var(--muted) 48%, var(--canvas)); }
.guide-tools { display: grid; gap: 9px; width: min(100%, 356px); }
.guide-tools button { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 9px 16px; border: 1px solid var(--line); border-radius: 16px; color: var(--text); background: var(--surface); text-align: start; }
.guide-tools button:hover { border-color: var(--line-strong); background: var(--surface-hover); }
.guide-tools svg { flex: none; color: var(--muted); }
.guide-tools span { font-size: 14px; overflow-wrap: anywhere; }
.guide-tools [data-tool="files"] svg { color: #ce8b25; }
.guide-tools :is([data-tool="browser"], [data-tool="terminal"]) svg { color: #427bc8; }
.sidebar-list { padding: 10px 12px; border-top: 1px solid var(--line); }
.sidebar-list h3 { margin: 2px 0 5px; font-size: 12px; color: var(--muted); }
.sidebar-list :is(button, a) { display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 5px; border: 0; border-radius: 5px; background: transparent; text-align: start; color: var(--text); overflow-wrap: anywhere; }
.sidebar-list :is(button, a):hover { background: var(--surface-hover); }
.sidebar-list :is(svg, small) { flex: none; }
.sidebar-list small { margin-inline-start: auto; color: var(--muted); }
.preview-bar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px; padding: 11px 12px; border-bottom: 1px solid var(--line); }
.preview-bar h2 { margin: 0; min-width: 0; font-size: 13px; overflow-wrap: anywhere; }
.preview-actions { display: flex; }
.preview-actions .el-button { margin: 0; padding-inline: 7px; }
.preview-text, .preview-note, .preview-markdown { margin: 0; padding: 13px; }
.preview-text { white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; font-size: 13px; line-height: 1.65; }
.preview-note { color: var(--muted); }
.preview-image { display: block; width: auto; max-width: 100%; max-height: 100%; margin: 10px auto; object-fit: contain; }
</style>
