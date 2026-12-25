<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, toRefs, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Check, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, CodeXml, Tags, FlaskConical, Square,
  Files, GitBranch, GitCompareArrows, Hammer, MessageSquare, MessagesSquare, List, PanelBottom,
  Play, Plus, RefreshCw, Save, Sparkles, X, Settings,
  RotateCcw, Search,
} from 'lucide-vue-next'
import { ElMessage, ElMessageBox } from 'element-plus'
import StudioDivider from '@/components/StudioDivider.vue'
import StudioAgentSettings from '@/components/StudioAgentSettings.vue'
import StudioLayouts from '@/components/StudioLayouts.vue'
import StudioDelivery from '@/components/StudioDelivery.vue'
import { useStudioLayout } from '@/useStudioLayout'
import CodingEditor from '@/components/CodingEditor.vue'
import SidebarRecentSection from '@/components/SidebarRecentSection.vue'
import StudioThreadDialog from '@/components/StudioThreadDialog.vue'
import StudioThreads from '@/components/StudioThreads.vue'
import StudioAssistant from '@/components/StudioAssistant.vue'
import StudioDock from '@/components/StudioDock.vue'
import StudioFiles from '@/components/StudioFiles.vue'
import StudioVersions from '@/components/StudioVersions.vue'
import type { StudioRelease } from '@/studioReleases'
import { codingDiff, codingFileMark, codingFileName, codingLanguage } from '@/stores/codingWorkbench'
import { createThread, displayPath, projectIssues, readDisplay, selectThread, threadPending, type ThreadAction,
  useDevelopmentStore, type Proposal, type StudioTab } from '@/stores/development'
import { defaultDisplay, startDebug } from '@/stores/bomPreview'
import { downloadEntry } from '@/projectFiles'
import { changedPaths, type Comparison, type StudioTool } from '@/studioChanges'
import StudioTools from '@/components/StudioTools.vue'
import { loadRuntime, record, stopRuntime } from '@/studioRuntime'
import { breakpoint, debugLog, pauseAt } from '@/studioDebug'
import StudioDiff from '@/components/StudioDiff.vue'
import { debugLink, inspectFiles, pluginTypes, type PluginType } from '@/pluginProjects'
import StudioProjectSwitcher from '@/components/StudioProjectSwitcher.vue'
import { usePlatformStore } from '@/stores/platform'
import '@/components/coding-workbench.css'
import './development.css'

const store = useDevelopmentStore()
const studio = store.forMember(usePlatformStore().currentUser.id)
const projectSettings = ref<InstanceType<typeof StudioAgentSettings>>()
const delivery = ref<InstanceType<typeof StudioDelivery>>()
const router = useRouter()
const route = useRoute()
const projectId = String(route.params.projectId)
const project = studio.projects.find(item => item.id === projectId)!
const settings = studio.settings
const body = ref<HTMLElement>()
const { narrow, mobile, agent, collapsed, show, cssSizes, setLayout, restore, revealEditor, revealChat,
  toggleChat, toggleFiles, toggleList, toggleDock, resize } = useStudioLayout(project, settings, body)
const sidebarAction = computed(() => (collapsed.value ? '展开' : '收起') + (agent.value ? '会话侧栏' : '项目文件'))
const { pane, review, diffFile } = toRefs(project)
const layoutMenu = ref<{ hide: () => void }>()
const fileTabs = ref<HTMLElement>()
function scrollTabs(e: WheelEvent) {
  const el = fileTabs.value
  if (!el || !e.deltaY || el.scrollWidth <= el.clientWidth) return
  e.preventDefault()
  el.scrollLeft += e.deltaY
}
const tabs = {
  versions: { label: '版本管理', icon: Tags },
  diff: { label: '代码差异', icon: GitCompareArrows },
}
const compact = computed(() => agent.value && !settings.title)
const editor = ref<InstanceType<typeof CodingEditor>>()
const assistant = ref<InstanceType<typeof StudioAssistant>>()
const threads = ref<InstanceType<typeof StudioThreads>>()
const threadList = ref<InstanceType<typeof SidebarRecentSection>>()
const floatingThreads = ref<InstanceType<typeof StudioThreads>>()
const threadDialog = ref<InstanceType<typeof StudioThreadDialog>>()
const active = computed(() => project.active)
const position = ref([1, 1])
const issues = computed(() => {
  const problems = projectIssues(project.source)
  try {
    const info = inspectFiles(project.source)
    if (info.bundle !== project.bundle || info.type !== project.type) problems.push({ path: 'manifest.json', reason: '清单与项目不一致，请核对 id 或通过项目配置调整插件类型。' })
  } catch (e) { problems.push({ path: 'manifest.json', reason: (e as Error).message }) }
  return problems
})
const changed = computed(() => changedPaths(project))
const dirty = (path: string) => project.source[path] !== project.saved[path]
const unsaved = computed(() => Object.keys(project.source).filter(dirty))
const thread = computed(() => project.threads[project.currentThread])
const pending = computed(() => threadPending(thread.value))
const diff = computed(() => review.value ? codingDiff(review.value.before, review.value.after) : [])
const running = computed(() => project.running && project.debug.debugging)

watch([pane, active, () => show.value.editor, agent], () => {
  fileTabs.value?.querySelector('.selected')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}, { flush: 'post', immediate: true })
watch(active, () => { position.value = [1, 1] })
onMounted(() => {
  if (route.query.tab === 'versions' || pane.value === 'versions') view('versions')
})
function view(tab: typeof pane.value) {
  if (tab !== 'code' && !project.extraTabs.includes(tab)) project.extraTabs.push(tab)
  pane.value = tab
  revealEditor()
}
function closeExtra(tab: StudioTab) {
  const index = project.extraTabs.indexOf(tab)
  project.extraTabs.splice(index, 1)
  if (pane.value === tab) pane.value = project.extraTabs[index] ?? project.extraTabs.at(-1) ?? 'code'
  if (tab === 'diff') project.review = undefined
}
function closeAllTabs() {
  project.tabs = []
  project.active = ''
  project.extraTabs = []
  project.pane = 'code'
  project.review = undefined
}
function toggleLayout() { setLayout(agent.value ? 'editor' : 'agent') }
function activateThread(id?: number) {
  threadList.value?.close()
  if (id === undefined) {
    threads.value?.clear()
    createThread(project)
  } else selectThread(project, id)
  revealChat()
  assistant.value?.focus()
}
function searchThreads() {
  if (agent.value && collapsed.value) {
    threadList.value?.pin()
    void nextTick(() => floatingThreads.value?.focus())
    return
  }
  if (agent.value) {
    if (!show.value.list) toggleList()
    void nextTick(() => threads.value?.focus())
    return
  }
  revealChat()
  void nextTick(() => assistant.value?.search())
}
function showFiles(tab: StudioTool) {
  if (!show.value.files) toggleFiles()
  project.explorer = tab
  if (tab === '搜索') void nextTick(() => body.value?.querySelector<HTMLInputElement>('.search-tool input')?.focus())
}
function manageThread(command: ThreadAction, id: number) {
  if (command !== 'pin' && command !== 'unread') threadList.value?.close()
  threadDialog.value?.open(command, id)
}
function resumeThread(id: number) {
  threads.value?.clear()
  activateThread(id)
}
function searchFiles() {
  showFiles('搜索')
}
function shortcut(e: KeyboardEvent) {
  if (e.isComposing || e.defaultPrevented || !(e.ctrlKey || e.metaKey) || document.querySelector('.el-overlay:not([style*="display: none"])')) return
  const key = e.code
  if (e.altKey && key === 'KeyU') searchThreads()
  else if (e.altKey && key === 'KeyJ' && !agent.value) toggleChat()
  else if (e.shiftKey && key === 'KeyJ') projectSettings.value?.open('界面与交互')
  else if (e.shiftKey && key === 'KeyL' && show.value.editor && pane.value === 'code') void reference()
  else if (e.shiftKey || e.altKey) return
  else if (key === 'KeyB') agent.value ? toggleList() : toggleFiles()
  else if (key === 'KeyE') toggleLayout()
  else if (key === 'KeyJ') toggleDock()
  else if (key === 'KeyS' && show.value.editor && pane.value === 'code' && active.value) save()
  else return
  e.preventDefault()
}
onMounted(() => window.addEventListener('keydown', shortcut))
onUnmounted(() => window.removeEventListener('keydown', shortcut))
function open(path: string, line = 0, column = 0, length = 0) {
  if (!Object.hasOwn(project.source, path)) return ElMessage.warning('文件已移动或删除。')
  if (!project.tabs.includes(path)) project.tabs.push(path)
  project.active = path
  view('code')
  if (line) void nextTick(() => editor.value?.reveal(line, column, length))
}
function close(path: string) {
  const index = project.tabs.indexOf(path)
  project.tabs.splice(index, 1)
  if (path === active.value) project.active = project.tabs[index] ?? project.tabs.at(-1) ?? ''
  if (pane.value === 'code' && !project.active) pane.value = project.extraTabs.at(-1) ?? 'code'
}
function save() {
  if (!active.value) return
  try { store.save(project, active.value) } catch (e) {
    ElMessage.warning((e as Error).message)
    return
  }
  ElMessage.success('已保存 ' + codingFileName(active.value))
}
function attachFile(path: string) {
  const t = thread.value
  if (t.running) return ElMessage.info('请等待本轮处理完成后再添加文件。')
  const id = 'source:' + path
  if (!t.attachedIds.includes(id)) t.attachedIds.push(id)
  t.updated = Date.now()
  revealChat()
  void nextTick(() => assistant.value?.focus())
}
async function reference() {
  const selected = editor.value?.selectedReference()
  if (!selected) return ElMessage.info('请先在编辑器中选中一段代码')
  revealChat()
  await nextTick()
  assistant.value?.attach(selected)
}
function showDiff(path: string, patch?: Proposal, scope: Comparison = 'initial') {
  project.scm.comparison = scope
  review.value = patch
  diffFile.value = path
  view('diff')
}
function canApply(patch: Proposal) {
  const owner = project.threads.find(item => item.messages.some(m => m.proposal === patch))
  return !!owner && !owner.archivedAt && !owner.running && store.canAccess(project)
    && Object.hasOwn(project.source, displayPath)
}
function resolve(patch: Proposal, action: 'accepted' | 'dismissed' | 'undone') {
  if (action !== 'dismissed') {
    if (!canApply(patch)) {
      ElMessage.warning('请检查当前项目的文件和原会话的处理状态。')
      return false
    }
    const undo = action === 'undone'
    if (project.source[displayPath] !== (undo ? patch.after : patch.before)) {
      ElMessage.warning('文件已被修改，本次操作已取消。请基于当前内容重新生成建议。')
      return false
    }
    project.source[displayPath] = undo ? patch.before : patch.after
  }
  patch.status = action
  if (pane.value === 'diff' && review.value === patch) closeExtra('diff')
  if (action === 'accepted' && pane.value === 'code') open(displayPath)
  return true
}
function build(entry?: PluginType) {
  project.output.push('❯ pnpm build   ·   ' + project.name)
  if (issues.value.length) {
    project.output.push('×  配置检查失败')
    open(issues.value[0].path)
    project.dock = '问题'
    ElMessage.error('请先解决配置问题')
    return false
  }
  try { store.save(project, undefined, entry) } catch (e) {
    ElMessage.warning((e as Error).message)
    return false
  }
  project.output.push('✓  显示配置有效', '✓  构建检查通过   ' + Object.keys(project.source).length + ' 个文件')
  revealEditor()
  if (!project.tabs.length && !project.extraTabs.length) open('manifest.json')
  project.dock = '输出'
  project.version = String(JSON.parse(project.source['manifest.json']).version || '0.1.0')
  ElMessage.success('已保存全部文件，构建检查通过')
  return true
}
async function run(entry?: PluginType) {
  if (!entry && (!project.debugger.configured || project.type === 'draft' || (project.debugger.entry && project.debugger.entry !== project.type))) return delivery.value?.open('debug')
  entry ??= project.debugger.entry
  const patch = pending.value
  if (patch && patch.before === project.source[displayPath] && canApply(patch)) {
    const choice = await ElMessageBox.confirm('当前有一份待确认的修改。可以先应用，再启动调试。', '运行并调试',
      { confirmButtonText: '应用并调试', cancelButtonText: '仅运行当前代码', distinguishCancelAndClose: true })
      .catch((reason: string) => reason)
    if (choice === 'confirm') {
      if (!resolve(patch, 'accepted')) return
    } else if (choice !== 'cancel') return
  }
  if (!build(entry)) return
  await launch()
}
async function launch(release?: StudioRelease) {
  const target = release?.snapshot ?? project
  const debug = project.debug
  project.debugRelease = release?.snapshot.version ?? ''
  project.debugSource = { ...target.source }
  const previousType = project.debugType
  project.debugType = target.type
  project.debugDisplay = readDisplay(target.source[displayPath])
    ?? { ...defaultDisplay, title: target.name, compareLabel: pluginTypes[target.type].label }
  debug.display = project.debugDisplay
  debug.plugin = target.name
  debug.version = 'v' + target.version
  if (project.debugType !== previousType) debug.logs = []
  loadRuntime(project)
  if (!release) project.debugger.configured = true
  if (project.debuggingBom) startDebug(debug, project.running)
  project.debugger.paused = false
  project.debugger.activeArgs = project.debugger.args
  if (project.debugger.activeArgs) debugLog(project, '调试参数 ' + project.debugger.activeArgs)
  if (!release) project.debugger.entry = undefined
  debug.debugging = true
  project.running = true
  const point = project.debugger.breaks.find(b => b.enabled && b.path in project.source && b.line <= project.source[b.path].split('\n').length)
  if (point && !release) {
    pauseAt(project,point.path,point.line)
    showFiles('运行和调试')
    open(point.path,point.line)
    ElMessage.info('已命中模拟断点，可单步执行或继续运行')
    return
  }
  await router.push(debugLink(project.id))
}
function stopDebug() {
  stopRuntime(project)
  ElMessage.success('已停止调试')
}
function reloadDebug() {
  if (project.debuggingBom) startDebug(project.debug, true)
  else record(project,'控制台','已重新加载 ' + project.debug.plugin + ' ' + project.debug.version)
  void router.push(debugLink(project.id))
}
function runTests() {
  revealEditor()
  project.dock = '输出'
  project.output.push('❯ pnpm test   ·   ' + project.name)
  if (issues.value.length) {
    project.output.push(...issues.value.map(item => '×  ' + item.path + ' · ' + item.reason))
  } else {
    const tests = Object.keys(project.source).filter(file => /\.(spec|test)\.[jt]sx?$/.test(file))
    project.output.push('✓  项目配置检查通过', tests.length ? '发现测试文件，未执行 · ' + tests.join('、') : '未发现测试文件')
  }
}
</script>

<template>
  <section class="development-page" :class="{ 'agent-layout': agent, compact }" :data-mobile="mobile">
    <header class="project-bar">
      <StudioProjectSwitcher :project="project" :projects="studio.projects" :compact="compact" />
      <div class="bar-actions">
        <div class="project-actions" role="group" aria-label="项目操作">
          <div class="run-group">
            <button class="theme-primary launch" aria-label="运行并调试" title="运行并调试当前代码" @click="run()">
              <Play :size="13" fill="currentColor" /><span v-if="running">重新运行</span><span v-else><span class="run-label">运行并</span>调试</span>
            </button>
            <el-dropdown trigger="click" placement="bottom-end" :show-arrow="false" :offset="7" popper-class="studio-more-menu">
              <button class="theme-primary run-options" title="运行选项" aria-label="运行选项"><ChevronDown :size="14" /></button>
              <template #dropdown><el-dropdown-menu>
                <el-dropdown-item :icon="Settings" @click="delivery?.open('debug')">运行配置</el-dropdown-item>
                <el-dropdown-item :icon="Hammer" @click="build()">仅构建</el-dropdown-item>
                <el-dropdown-item :icon="FlaskConical" @click="runTests">运行单元测试</el-dropdown-item>
                <template v-if="running">
                  <el-dropdown-item divided :icon="Play" @click="router.push(debugLink(project.id))">返回调试</el-dropdown-item>
                  <el-dropdown-item :icon="RefreshCw" @click="reloadDebug">重新加载</el-dropdown-item>
                  <el-dropdown-item :icon="Square" @click="stopDebug">停止调试</el-dropdown-item>
                </template>
              </el-dropdown-menu></template>
            </el-dropdown>
          </div>
          <button v-if="running" class="icon-button stop-run" aria-label="停止调试" title="停止调试" @click="stopDebug"><Square :size="13" fill="currentColor" /></button>
          <button class="version-action" aria-label="版本管理" title="版本管理"
            :aria-current="show.editor && pane === 'versions' ? 'page' : undefined" @click="view('versions')">
            <Tags :size="15" /><span>版本管理</span>
          </button>
        </div>
        <span class="separator" aria-hidden="true" />
        <el-popover ref="layoutMenu" trigger="click" placement="bottom-end" :width="266" :show-arrow="false" popper-class="studio-layout-menu">
          <template #reference>
            <button class="layout-trigger" aria-label="切换窗口布局" title="窗口布局 · ⌘ / Ctrl E">
              {{ agent ? 'Agent' : 'Editor' }}<ChevronDown :size="13" />
            </button>
          </template>
          <div class="layout-popover">
            <header>窗口布局<small>⌘ / Ctrl E</small></header>
            <StudioLayouts :model-value="project.layout" @update:model-value="setLayout($event); layoutMenu?.hide()" />
            <div class="panel-menu" @click="layoutMenu?.hide()">
              <template v-if="!narrow">
                <button v-if="agent" @click="toggleList"><List />会话侧栏<Check v-if="show.list" /></button>
                <button @click="toggleFiles"><Files />项目文件<Check v-if="show.files" /></button>
                <button v-if="!agent" @click="toggleChat"><MessageSquare />AI 会话<Check v-if="show.chat" /></button>
                <button @click="toggleDock"><PanelBottom />底部面板<Check v-if="show.editor && project.dock" /></button>
              </template>
              <button @click="restore"><RotateCcw />恢复默认布局</button>
              <button @click="projectSettings?.open('界面与交互')"><Settings />界面与交互</button>
            </div>
          </div>
        </el-popover>
        <div v-if="!narrow" class="toggle-panels" role="group" aria-label="面板显示">
          <button class="icon-button" title="切换底部面板" aria-label="切换底部面板" :aria-pressed="show.editor && !!project.dock" @click="toggleDock"><PanelBottom :size="16" /></button>
          <button class="icon-button" :aria-pressed="agent ? show.files : show.chat" :title="agent ? '切换项目文件' : '切换 AI 会话'"
            :aria-label="agent ? '切换项目文件' : '切换 AI 会话'" @click="agent ? toggleFiles() : toggleChat()">
            <component :is="agent ? Files : MessageSquare" :size="16" />
          </button>
        </div>
        <button class="icon-button" title="项目配置" aria-label="项目配置" aria-haspopup="dialog" @click="projectSettings?.open()"><Settings :size="16" /></button>
      </div>
    </header>

    <nav v-if="narrow" class="mobile-nav" aria-label="开发视图">
      <button v-if="agent" :aria-pressed="show.list" @click="toggleList"><List :size="14" />会话</button>
      <button :aria-pressed="show.files" @click="mobile = 'files'"><Files :size="14" />文件</button>
      <button :aria-pressed="show.editor" @click="revealEditor"><CodeXml :size="14" />编辑器</button>
      <button :aria-pressed="show.chat" @click="revealChat"><MessageSquare :size="14" />对话</button>
      <button @click="toggleDock"><PanelBottom :size="14" />终端</button>
    </nav>

    <div ref="body" class="studio-body" :style="cssSizes">
      <button v-if="!narrow" type="button" class="shell-sidebar-toggle" :aria-label="sidebarAction"
        :title="sidebarAction + ' · ⌘ / Ctrl B'" :aria-expanded="!collapsed" :aria-controls="agent ? 'studio-threads' : 'studio-files'"
        @click="agent ? toggleList() : toggleFiles()">
        <component :is="collapsed ? ChevronRight : ChevronLeft" :size="13" aria-hidden="true" />
      </button>
      <nav v-if="collapsed" class="studio-rail" :aria-label="agent ? '开发会话工具' : '项目文件工具'">
        <template v-if="agent">
          <button class="icon-button" title="新建会话" aria-label="新建会话" @click="activateThread()"><Plus /></button>
          <button class="icon-button" title="搜索会话" aria-label="搜索会话" @click="searchThreads"><Search /></button>
          <SidebarRecentSection ref="threadList" label="会话列表" compact :offset="18">
            <template #icon><MessagesSquare :size="17" :stroke-width="1.7" aria-hidden="true" /></template>
            <template #heading />
            <StudioThreads ref="floatingThreads" :project="project" mode="compact" @switch="activateThread" @action="manageThread" />
          </SidebarRecentSection>
        </template>
        <StudioTools v-else rail :project="project" :changes="changed" @choose="showFiles" />
      </nav>
      <StudioFiles v-show="show.files" id="studio-files" :narrow="narrow" :project="project" :changes="changed"
        @tool="showFiles" @run="run" @stop="stopDebug" @workspace="router.push(debugLink(project.id))" @attach="attachFile" @open="open" @diff="showDiff" @close="toggleFiles" />
      <StudioDivider v-if="!narrow && show.files" label="调整项目文件宽度" @resize="resize('files', $event)" />
      <main v-show="show.editor" class="stage">
        <div class="file-header">
          <div ref="fileTabs" class="file-tabs" aria-label="编辑器标签" @wheel="scrollTabs">
            <div v-for="path in project.tabs" :key="path" :class="{ selected: pane === 'code' && active === path }">
              <button :title="path" :aria-pressed="pane === 'code' && active === path" @click="open(path)">
                <span class="studio-mark" :data-kind="codingFileMark(path)">{{ codingFileMark(path) }}</span>{{ codingFileName(path) }}
              </button>
              <button :aria-label="'关闭 ' + path" :title="dirty(path) ? '关闭并保留草稿' : '关闭'" class="close-tab" @click="close(path)">
                <span v-if="dirty(path)" class="dirty" /><X v-else :size="13" />
              </button>
            </div>
            <div v-for="key in project.extraTabs" :key="'special:' + key" :class="{ selected: pane === key }">
              <button :aria-pressed="pane === key" @click="view(key)"><component :is="tabs[key].icon" :size="14" />{{ tabs[key].label }}</button>
              <button class="close-tab" :aria-label="'关闭' + tabs[key].label" @click="closeExtra(key)"><X :size="13" /></button>
            </div>
          </div>
          <el-dropdown trigger="click" placement="bottom-end">
            <button class="icon-button" title="所有标签" aria-label="所有标签"><ChevronDown :size="15" /></button>
            <template #dropdown><el-dropdown-menu>
              <el-dropdown-item v-for="file in project.tabs" :key="file" @click="open(file)">{{ file }}</el-dropdown-item>
              <el-dropdown-item v-for="key in project.extraTabs" :key="key" @click="view(key)">{{ tabs[key].label }}</el-dropdown-item>
              <el-dropdown-item divided @click="searchFiles"><Search :size="14" />搜索项目</el-dropdown-item>
              <el-dropdown-item @click="closeAllTabs">关闭所有标签</el-dropdown-item>
            </el-dropdown-menu></template>
          </el-dropdown>
          <button class="icon-button" aria-label="保存当前文件" title="保存当前文件 ⌘/Ctrl S" :disabled="pane !== 'code' || !active || !!project.binaries[active]" @click="save"><Save :size="15" /></button>
        </div>
        <div v-if="active" v-show="pane === 'code'" class="source-area">
          <div class="crumb">
            <template v-for="(part, n) in active.split('/')" :key="n">
              <ChevronRight v-if="n" :size="12" /><span>{{ part }}</span>
            </template>
            <span class="grow" />
            <button v-if="!project.binaries[active]" title="引用选中代码" @click="reference"><Sparkles :size="13" />引用选区</button>
          </div>
          <div v-if="project.binaries[active]" class="studio-empty">
            <span>二进制文件 · {{ (project.binaries[active].length / 1024).toFixed(1) }} KB</span>
            <button class="action-link" @click="downloadEntry(project, active)">下载文件</button>
          </div>
          <CodingEditor v-else :key="active" ref="editor" v-model="project.source[active]" :path="active"
            :breakpoints="project.debugger.breaks.filter(b=>b.path===active && b.enabled).map(b=>b.line)"
            :paused-line="running && project.debugger.paused && project.debugger.path===active ? project.debugger.line : undefined"
            @breakpoint="breakpoint(project,$event)" @position="(line, col) => position = [line, col]" @save="save" @reference="reference" />
        </div>
        <div v-else-if="pane === 'code'" class="studio-empty">
          <CodeXml :size="42" :stroke-width="1.4" />
          <button @click="searchFiles"><Search :size="15" />搜索项目文件</button>
          <button @click="view('versions')"><Tags :size="15" />版本管理</button>
          <button @click="toggleDock"><PanelBottom :size="15" />{{ project.dock ? '关闭' : '显示' }}终端</button>
        </div>
        <StudioVersions v-if="pane === 'versions'" :project="project" @create="delivery?.open('create')" @run="launch" />
        <StudioDiff v-if="pane === 'diff' && !review" :project="project" @open="open" />
        <div v-if="pane === 'diff' && review" class="diff-area">
          <div class="diff-heading">
            <span>{{ diffFile }} · {{ review?.status === 'saved' ? '保存时的变更' : 'AI 修改建议' }}</span>
            <span class="grow" />
            <div v-if="review?.status === 'pending'" class="review-controls" :class="{ island: settings.floating }">
              <button class="action-link" @click="resolve(review, 'dismissed')">忽略</button>
              <button class="theme-primary" :disabled="!canApply(review)" @click="resolve(review, 'accepted')">应用修改</button>
            </div>
            <button class="icon-button" aria-label="查看源文件" title="查看源文件" :disabled="!Object.hasOwn(project.source, diffFile)" @click="open(diffFile)"><CodeXml :size="16" /></button>
          </div>
          <div class="diff-lines">
            <div v-if="diff.every(line => line.kind === 'same')" class="studio-empty">暂无代码差异</div>
            <div v-else v-for="(line, index) in diff" :key="index" :class="line.kind">
              <span>{{ line.left }}</span><span>{{ line.right }}</span><b>{{ line.kind === 'added' ? '+' : line.kind === 'removed' ? '−' : '' }}</b>{{ line.text }}
            </div>
          </div>
        </div>
        <StudioDivider v-if="project.dock" horizontal label="调整底部面板高度" @resize="resize('dock', $event)" />
        <StudioDock v-show="project.dock" :project="project" :issues="issues" @open="open" @build="build" />
      </main>
      <StudioDivider v-if="!narrow && show.chat" label="调整 AI 会话宽度" @resize="resize('chat', $event)" />
      <StudioAssistant v-show="show.chat" ref="assistant" :project="project" :settings="settings" :narrow="narrow"
        :issues="issues" @review="showDiff(displayPath, $event)" @resolve="resolve"
        @dock="project.dock = $event; revealEditor()" @file="open" @close="toggleChat" @action="manageThread" />
      <StudioDivider v-if="show.list && !narrow" label="调整会话侧栏宽度" @resize="resize('list', $event)" />
      <aside v-if="agent" v-show="show.list" id="studio-threads" class="threads" aria-label="开发会话列表">
        <StudioThreads ref="threads" :project="project" mode="sidebar" @switch="activateThread" @action="manageThread" />
      </aside>
    </div>

    <footer v-if="settings.status" class="studio-status">
      <span :title="project.scm.branch"><GitBranch :size="13" /><b class="project-branch">{{ project.scm.branch }}</b></span>
      <span><CircleCheck :size="13" />{{ unsaved.length ? unsaved.length + ' 个文件未保存' : '已保存' }}</span>
      <span>v{{ project.version }}</span>
      <div class="grow" />
      <template v-if="pane === 'code' && active && !project.binaries[active] && show.editor"><span>行 {{ position[0] }}，列 {{ position[1] }}</span><span>{{ codingLanguage(active) }}</span><span>UTF-8</span></template>
      <span class="runtime"><i class="light" />个人 dsh · {{ running ? (project.debugRelease ? 'v' + project.debugRelease : '开发版') + (project.debugger.paused ? ' 已暂停' : ' 调试中') : '未调试' }}</span>
    </footer>

    <StudioThreadDialog ref="threadDialog" :project="project" @resume="resumeThread" />
    <StudioAgentSettings ref="projectSettings" :project="project" @open-file="open" />
    <StudioDelivery ref="delivery" :project="project" @debug="run" @created="view('versions')" />
  </section>
</template>
