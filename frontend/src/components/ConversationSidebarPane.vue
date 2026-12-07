<script setup lang="ts">
import { computed } from 'vue'
import { Clock, Compass, FileText, FolderOpen, Globe, Terminal } from 'lucide-vue-next'
import type { Conversation, Message } from '@/stores/platform'
import type { ResolvedWorkspaceDirectory } from '@/workspaceDirectory'
import type { SidebarPane, SidebarTab } from './conversationSidebarLayout'
import ConversationFileTree from './ConversationFileTree.vue'
import ConversationMarkdown from './ConversationMarkdown.vue'
import ConversationSidebarBrowser from './ConversationSidebarBrowser.vue'
import ConversationSidebarTerminal from './ConversationSidebarTerminal.vue'

const props = defineProps<{
  pane: SidebarPane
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
const tools = computed(() => [
  { id: 'files' as const, label: '工作区文件', description: '查看或引用当前工作目录的资料', icon: FolderOpen },
  { id: 'terminal' as const, label: '新建终端', description: '查看原型中的模拟命令输出', icon: Terminal },
  { id: 'browser' as const, label: '浏览器', description: '在侧栏尝试预览网页', icon: Globe },
  ...(props.tasks.length ? [{ id: 'tasks' as const, label: '关联自动化', description: '查看关联任务及其状态', icon: Clock }] : []),
])
const artifacts = computed(() => props.conversation?.messages.filter(message => message.artifactName) ?? [])
const activeFile = computed(() => props.pane.active.startsWith('file:')
  ? props.directory?.files.find(file => file.id === props.pane.active.slice(5)) : undefined)
const activeArtifact = computed(() => props.pane.active.startsWith('artifact:')
  ? artifacts.value.find(message => message.id === props.pane.active.slice(9)) : undefined)
const savedArtifact = computed(() => props.directory?.files.find(file => file.id === 'artifact-' + activeArtifact.value?.id))
const previewText = computed(() => activeFile.value?.content ?? savedArtifact.value?.content ?? activeArtifact.value?.artifactContent ?? activeArtifact.value?.text)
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
    <div v-if="pane.active === 'guide'" class="sidebar-guide">
      <Compass :size="52" class="guide-icon" aria-hidden="true" />
      <div class="guide-tools">
        <button v-for="tool in tools" :key="tool.id" type="button" @click="emit('openTab', tool.id, true)">
          <component :is="tool.icon" :size="21" aria-hidden="true" />
          <span><strong>{{ tool.label }}</strong><small>{{ tool.description }}</small></span>
        </button>
      </div>
    </div>

    <div v-if="pane.tabs.includes('files')" v-show="pane.active === 'files'">
      <ConversationFileTree v-if="directory" :directory="directory" :active-file-id="activeFile?.id" @open-file="emit('openTab', `file:${$event}`)" />
      <p v-else class="preview-note">工作目录不可用。</p>
      <div v-if="artifacts.length" class="sidebar-list">
        <h3>会话产物</h3>
        <button v-for="item in artifacts" :key="item.id" type="button" @click="emit('openTab', `artifact:${item.id}`)">
          <FileText :size="15" aria-hidden="true" />{{ artifactName(item) }}
        </button>
      </div>
    </div>

    <ConversationSidebarTerminal v-if="pane.tabs.includes('terminal')" v-show="pane.active === 'terminal'" />
    <ConversationSidebarBrowser v-if="pane.tabs.includes('browser')" v-show="pane.active === 'browser'" />
    <section v-if="pane.active === 'tasks'" class="sidebar-list">
      <h3>关联自动化</h3>
      <RouterLink v-for="task in tasks" :key="task.id" :to="{ name: 'personal-automation-detail', params: { id: task.id } }">
        <Clock :size="15" aria-hidden="true" /><span>{{ task.name }}</span><small>{{ task.status }}</small>
      </RouterLink>
      <p v-if="!tasks.length" class="preview-note">当前会话暂无关联任务。</p>
    </section>

    <div v-if="activeFile || activeArtifact" class="document-preview">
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
      <ConversationMarkdown v-else-if="markdown && previewText" class="preview-markdown" :text="previewText" />
      <pre v-else-if="previewText" class="preview-text">{{ previewText }}</pre>
      <p v-else class="preview-note">可下载后查看此文件。</p>
    </div>
    <p v-else-if="pane.active.startsWith('file:') || pane.active.startsWith('artifact:')" class="preview-note">此文件已不可用。</p>
  </div>
</template>

<style scoped>
.sidebar-body { flex: 1; min-height: 0; overflow: auto; }
.sidebar-guide { display: flex; flex-direction: column; justify-content: center; align-items: center; min-height: 100%; gap: 24px; padding: 24px; }
.guide-icon { color: var(--muted); }
.guide-tools { display: grid; gap: 12px; width: min(100%, 380px); }
.guide-tools button { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 10px 14px; border: 1px solid var(--line); border-radius: 12px; color: var(--text); background: var(--surface); text-align: start; }
.guide-tools button:hover { background: var(--soft); }
.guide-tools svg { flex: none; color: var(--muted); }
.guide-tools strong, .guide-tools small { display: block; }
.guide-tools strong { font-size: 14px; font-weight: 550; }
.guide-tools small { margin-top: 3px; color: var(--muted); }
.sidebar-list { padding: 10px 12px; border-top: 1px solid var(--line); }
.sidebar-list h3 { margin: 2px 0 5px; font-size: 12px; color: var(--muted); }
.sidebar-list :is(button, a) { display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 5px; border: 0; border-radius: 5px; background: transparent; text-align: start; color: var(--text); overflow-wrap: anywhere; }
.sidebar-list :is(button, a):hover { background: var(--soft); }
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
