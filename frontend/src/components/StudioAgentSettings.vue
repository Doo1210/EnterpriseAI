<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { ChevronRight, FileCode2, FileText, FolderCog, Info, PanelsTopLeft, Plus, RotateCcw, Search, Settings2, type LucideIcon } from 'lucide-vue-next'
import { ElMessage, ElMessageBox } from 'element-plus'
import { usePlatformStore } from '@/stores/platform'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { useDevelopmentStore, type Project } from '@/stores/development'
import { assistantPromptLength, assistantPromptLimit } from '@/assistantPrompt'
import { capabilityKinds, directorySkills, presetInstructions, studioResources, useStudioCatalog, type CapabilityKind, type StudioResources } from '@/studioAgent'
import { resourceIcons } from '@/resourceNavigation'
import { toolTabs, type ToolTab } from '@/toolCatalog'
import { createEntry } from '@/projectFiles'
import AssistantResourcePicker from './AssistantResourcePicker.vue'
import AssistantResourceCards, { type ReferenceCard } from './AssistantResourceCards.vue'
import AssistantResourceRow from './AssistantResourceRow.vue'
import AssistantCapabilitySettings from './AssistantCapabilitySettings.vue'
import FilterTabs from './FilterTabs.vue'
import StudioConfig from './StudioConfig.vue'
import StudioSettings from './StudioSettings.vue'
import './projectDialogs.css'

const props = defineProps<{ project?: Project }>()
const emit = defineEmits<{ openFile: [path: string] }>()
const store = useDevelopmentStore()
const platform = usePlatformStore()
const access = useAssetAccessStore()
const catalog = useStudioCatalog()
const studio = computed(() => store.forMember(platform.currentUser.id))
const preset = computed(() => studio.value.preset)
const editingGlobal = ref(false)
const project = computed(() => editingGlobal.value ? undefined : props.project)
const preferences = ref({ ...studio.value.settings })
const entry = ref<Project['type']>('draft')
const expanded = ref(false)
const globalSection = useId()
const scrollArea = ref<HTMLElement>()
const visible = ref(false)
const picker = ref(false)
const query = ref('')
const toolTab = ref<ToolTab>('')
type Page = '基本信息' | '项目规则' | '开发规则' | '界面与交互' | CapabilityKind
const icons: Record<Page, LucideIcon> = {
  ...resourceIcons, 基本信息: Info, 项目规则: FileText, 开发规则: FileText, 界面与交互: PanelsTopLeft,
}
const page = ref<Page>('技能')
const pages = computed<Page[]>(() => {
  const resources = capabilityKinds.filter(kind => access.libraryMenu.some(item => item.type === kind))
  return project.value ? ['基本信息', '项目规则', ...resources] : ['开发规则', ...resources, '界面与交互']
})
const noun = computed(() => page.value === 'MCP' ? ' MCP 服务' : page.value)
const draft = ref<StudioResources>(studioResources())
const instructions = ref('')
const savedInstructions = ref('')
const saved = ref('')
function signature(resources: StudioResources) {
  return JSON.stringify(capabilityKinds.map(kind => [...resources[kind]].sort()))
}
const count = computed(() => assistantPromptLength(instructions.value))
const tooLong = computed(() => !project.value && count.value > assistantPromptLimit)
const dirty = computed(() => instructions.value !== savedInstructions.value || signature(draft.value) !== saved.value
  || (project.value ? entry.value !== project.value.type : JSON.stringify(preferences.value) !== JSON.stringify(studio.value.settings)))
const selected = computed(() => page.value === '技能' || page.value === 'MCP' ? page.value : undefined)
const inherited = computed(() => new Set(project.value && page.value in draft.value
  ? preset.value.resources[page.value as CapabilityKind] : []))
const options = computed(() => catalog.references.value.filter(item => item.kind === selected.value)
  .map(item => ({ ...item, bound: inherited.value.has(item.id) || draft.value[item.kind].includes(item.id) })))
const term = computed(() => query.value.trim().toLocaleLowerCase())
const matches = (text: string) => text.toLocaleLowerCase().includes(term.value)
function cards(ids: string[]): ReferenceCard[] {
  const byId = new Map(options.value.map(item => [item.id, item]))
  return ids.map((id): ReferenceCard => {
    const item = byId.get(id)
    if (!item) return { id, name: '失效的资源引用', source: '', status: '不可用', reason: '资源已删除或当前账号无权访问。' }
    return { ...item, status: item.reason ? '不可用' : undefined,
      mcpTools: !item.reason && item.kind === 'MCP' ? access.connectorTools(id) : undefined }
  }).filter(item => matches(item.name + ' ' + item.description))
}
const inheritedCards = computed(() => cards([...inherited.value]))
const ownCards = computed(() => cards(selected.value ? draft.value[selected.value].filter(id => !inherited.value.has(id)) : []))
const skills = computed(() => project.value && page.value === '技能'
  ? directorySkills(project.value.source).filter(skill => matches(skill.name + ' ' + skill.description + ' ' + skill.path)) : [])
const switches = computed(() => {
  if (page.value !== '工具') return []
  return catalog.tools.value.filter(item => !toolTab.value || item.group?.source === toolTab.value)
    .map(item => ({ ...item, bound: inherited.value.has(item.id) || draft.value.工具.includes(item.id),
      inherited: inherited.value.has(item.id) }))
})
const globalTools = computed(() => switches.value.filter(item => item.inherited))
const projectTools = computed(() => switches.value.filter(item => !item.inherited))
const globalCount = computed(() => {
  if (page.value === '项目规则') return assistantPromptLength(preset.value.instructions)
  if (page.value === '工具') return globalTools.value.filter(item =>
    [item.name, item.identifier, item.description, item.group?.title, item.condition].some(value => value && matches(value))).length
  return inheritedCards.value.length
})
watch([term, toolTab], () => {
  expanded.value = !!term.value && globalCount.value > 0
  scrollArea.value?.scrollTo(0, 0)
})
function toggle(id: string, enabled: boolean) {
  if (inherited.value.has(id)) return
  const kind = page.value as CapabilityKind
  const ids = new Set(draft.value[kind])
  if (enabled) ids.add(id)
  else ids.delete(id)
  draft.value[kind] = [...ids]
}
function add(ids: string[]) {
  for (const id of ids) toggle(id, true)
  picker.value = false
  query.value = ''
}
function open(initial?: '界面与交互') {
  editingGlobal.value = !props.project || initial === '界面与交互'
  const current = project.value
  page.value = initial ?? (current ? (pages.value.includes('技能') ? '技能' : '基本信息') : '开发规则')
  const values = current?.agentResources ?? preset.value.resources
  saved.value = signature(values)
  draft.value = studioResources()
  for (const kind of capabilityKinds) draft.value[kind] = [...values[kind]]
  preferences.value = { ...studio.value.settings }
  entry.value = current?.type ?? 'draft'
  instructions.value = savedInstructions.value = current ? current.source['AGENTS.md'] ?? '' : preset.value.instructions
  query.value = ''
  toolTab.value = ''
  expanded.value = false
  visible.value = true
}
defineExpose({ open })
watch(page, () => { picker.value = false; expanded.value = false; query.value = ''; toolTab.value = '' })
watch(() => platform.currentUser.id, () => { visible.value = picker.value = false })
function save() {
  if (tooLong.value || !dirty.value) return
  const current = project.value
  if (current) {
    if (!store.canAccess(current)) return ElMessage.warning('当前项目已不可用。')
    const path = 'AGENTS.md'
    const rulesChanged = instructions.value !== savedInstructions.value
    if (rulesChanged && ((current.source[path] ?? '') !== savedInstructions.value || current.binaries[path]))
      return ElMessage.warning('请先在编辑器核对最新的 AGENTS.md。')
    try {
      if (entry.value !== current.type) store.save(current, 'manifest.json', entry.value)
      if (rulesChanged) {
        if (!Object.hasOwn(current.source, path)) createEntry(current, path, false)
        current.source[path] = instructions.value
        store.save(current, path)
      }
    } catch (error) { return ElMessage.warning((error as Error).message) }
    current.agentResources = draft.value
  } else {
    preset.value.instructions = instructions.value
    preset.value.resources = draft.value
    Object.assign(studio.value.settings, preferences.value)
  }
  visible.value = false
  ElMessage.success(current ? '项目配置已保存' : '全局配置已保存')
}
async function close(next?: () => void) {
  if (dirty.value) {
    const confirmed = await ElMessageBox.confirm('关闭后将放弃本次编辑。', '有未保存的配置', {
      confirmButtonText: '放弃修改', cancelButtonText: '继续编辑', type: 'warning',
    }).catch(() => false)
    if (!confirmed) return
  }
  visible.value = false
  next?.()
}
function openFile(path: string) { void close(() => emit('openFile', path)) }
</script>

<template>
  <el-dialog v-model="visible" class="project-dialog studio-config-dialog" width="min(980px, 96vw)" align-center
    append-to-body destroy-on-close :close-on-click-modal="false" :before-close="() => close()">
    <template #header="{ titleId }">
      <div class="scope-header">
        <h2 class="dialog-title" :id="titleId">
          <component :is="project ? FolderCog : Settings2" :size="20" />{{ project ? '项目配置' : '全局配置' }}
          <span v-if="project" class="scope-name" :title="project.name">{{ project.name }}</span>
        </h2>
        <p v-if="project" class="scope-hint">仅对当前项目生效。继承项只读，可在项目首页的「全局配置」中修改。</p>
        <p v-else class="scope-hint">你现有和新建的项目都会自动继承这些配置，不影响其他成员。</p>
      </div>
    </template>
    <div class="configuration-layout">
      <nav class="configuration-navigation" aria-label="配置分类">
        <ul class="configuration-section-list">
          <li v-for="key in pages" :key="key" :class="{ split: key === '技能' || key === '界面与交互' }">
            <button type="button" class="configuration-section-button" :aria-current="key === page ? 'true' : undefined"
              @click="page = key; ($event.currentTarget as HTMLElement).scrollIntoView({ block: 'nearest', inline: 'nearest' })">
              <component :is="icons[key]" :size="16" />{{ key }}
            </button>
          </li>
        </ul>
      </nav>
      <div :key="page" class="configuration-content">
        <div class="configuration-heading">
          <div class="panel-heading">
            <h2>{{ page }}</h2>
            <el-input v-if="selected" v-model="query" class="query" clearable :prefix-icon="Search"
              :aria-label="'搜索' + page" :placeholder="'搜索' + page" />
            <el-button v-if="selected" aria-haspopup="dialog" @click="picker = true"><Plus :size="15" />添加{{ noun }}</el-button>
          </div>
          <p v-if="page === '开发规则'">填写编码规范和协作习惯，保存后从下一轮对话生效。</p>
          <p v-else-if="page === '项目规则'">补充当前项目的开发约定，保存到项目根目录的 AGENTS.md，随源码导出。</p>
          <p v-else-if="page === '工具'">已开启 {{ switches.filter(row => row.bound).length }} 项{{ project ? '，其中 ' + globalTools.length + ' 项来自全局配置。' : '。' }}</p>
          <div v-if="page === '工具'" class="tool-search">
            <FilterTabs v-model="toolTab" :options="toolTabs" label="工具来源" />
            <el-input v-model="query" class="query" clearable :prefix-icon="Search" aria-label="搜索工具" placeholder="搜索名称或用途" />
          </div>
        </div>
        <div ref="scrollArea" class="settings-body">
          <section v-if="project && page !== '基本信息'" class="global-section">
            <button class="global-toggle" type="button" :aria-expanded="expanded" :aria-controls="globalSection"
              aria-label="全局配置" @click="expanded = !expanded">
              <ChevronRight :size="15" /><strong>全局配置</strong>
              <span class="count">{{ page === '项目规则' ? globalCount.toLocaleString() + ' 个字符' : term ? '匹配 ' + globalCount + ' 项' : globalCount }}</span>
              <span class="readonly">只读</span>
            </button>
            <div :id="globalSection" v-show="expanded" class="global-content">
              <template v-if="expanded">
                <div v-if="!globalCount" class="empty-group">{{ term ? '全局配置中没有匹配项' : '暂无全局' + (page === '项目规则' ? '开发规则' : noun) }}</div>
                <div v-else-if="page === '项目规则'" class="global-rules">{{ preset.instructions }}</div>
                <AssistantResourceCards v-else-if="selected" embedded :kind="selected" :label="noun" :items="inheritedCards" read-only />
                <AssistantCapabilitySettings v-else :items="globalTools" :tool-tab="toolTab" :query="query" read-only
                  :organization="false" :icon="icons.工具" label="工具" />
              </template>
            </div>
          </section>
          <StudioConfig v-if="project && page === '基本信息'" v-model="entry" :project="project" @open="openFile" />
          <StudioSettings v-else-if="page === '界面与交互'" :settings="preferences" />
          <template v-else-if="page === '开发规则' || page === '项目规则'">
            <h3 v-if="project">当前项目</h3>
            <el-input v-model="instructions" type="textarea" resize="none" :rows="project ? 10 : 14" :aria-label="page" :aria-invalid="tooLong"
              :placeholder="project ? '例如，修改对比逻辑时同时更新测试用例。' : '例如，默认用中文回复，修改代码后运行相关测试。'" />
            <div class="prompt-meta">
              <button v-if="project && Object.hasOwn(project.source, 'AGENTS.md')" class="action-link" @click="openFile('AGENTS.md')">
                在编辑器中打开 AGENTS.md
              </button>
              <button v-else-if="!project" class="action-link" :disabled="instructions === presetInstructions" @click="instructions = presetInstructions">
                <RotateCcw :size="14" />恢复默认规则
              </button>
              <span :class="{ error: tooLong }">{{ count.toLocaleString() }}{{ project ? ' 个字符' : ' / ' + assistantPromptLimit.toLocaleString() }}</span>
            </div>
          </template>
          <template v-else-if="selected">
            <section v-if="project || ownCards.length">
              <h3 v-if="project">当前项目 <span>{{ ownCards.length + skills.length }}</span></h3>
              <AssistantResourceCards v-if="ownCards.length" embedded :kind="selected" :label="noun" :items="ownCards"
                :read-only="false" @remove="toggle($event, false)" />
              <AssistantResourceRow v-for="skill in skills" :key="skill.path" class="directory-skill" :name="skill.name"
                :description="skill.description" source="目录技能">
                <button class="action-link" :title="skill.path" @click="openFile(skill.path)"><FileCode2 :size="15" />{{ skill.path }}</button>
              </AssistantResourceRow>
              <div v-if="!ownCards.length && !skills.length" class="empty-group">{{ term ? '当前项目中没有匹配项' : '当前项目尚未单独添加' + noun }}</div>
            </section>
            <el-empty v-else :description="term ? '没有符合条件的' + noun : '尚未添加' + noun" :image-size="78" />
          </template>
          <section v-else-if="page === '工具'">
            <h3 v-if="project">当前项目 <span v-if="!term">{{ projectTools.filter(item => item.bound).length }} 项已开启</span></h3>
            <div v-if="!projectTools.length && globalTools.length" class="empty-group">{{ term ? '当前项目中没有匹配项' : '此分类的工具均已从全局配置继承' }}</div>
            <AssistantCapabilitySettings v-else :items="projectTools" :tool-tab="toolTab" :query="query" :read-only="false"
              :organization="false" :icon="icons.工具" label="工具" @toggle="toggle" />
          </section>
        </div>
      </div>
    </div>
    <template #footer>
      <div class="settings-footer">
        <span v-if="tooLong" role="alert">开发规则不能超过 {{ assistantPromptLimit.toLocaleString() }} 个字符</span>
        <el-button @click="close()">取消</el-button>
        <el-button type="primary" :disabled="!dirty || tooLong" @click="save">保存并生效</el-button>
      </div>
    </template>
    <AssistantResourcePicker v-if="picker && selected" :noun="noun" :icon="icons[selected]" :options="options"
      :organization="false" @close="picker = false" @apply="add" />
  </el-dialog>
</template>

<style scoped src="../configurationLayout.css"></style>
<style>
.studio-config-dialog > .el-dialog__body { height:570px; padding:0; overflow:hidden; container-type:inline-size; }
</style>
<style scoped>
.scope-header { display:flex; align-items:center; gap:12px; }
.dialog-title { min-width:0; white-space:nowrap; }
.dialog-title svg { flex:none; }
.scope-name { max-width:220px; padding:1px 8px; border-radius:5px; background:var(--surface-muted); font-size:13px; line-height:20px; font-weight:500; color:var(--text-secondary); overflow:hidden; text-overflow:ellipsis; }
.scope-hint { flex:none; margin:0; padding-left:12px; border-left:1px solid var(--line); font-size:13px; line-height:18px; color:var(--muted); }
.configuration-layout { height:100%; gap:0; grid-template-rows:minmax(0,1fr); }
.configuration-navigation { border:none; border-right:1px solid var(--line); border-radius:0; background:var(--surface-subtle); padding:16px 10px; overflow:auto; }
.configuration-section-list { gap:4px; }
.split { border-top:1px solid var(--line); margin-top:7px; padding-top:10px; }
.configuration-content { height:100%; display:flex; flex-direction:column; min-height:0; color:var(--text); }
.configuration-heading { margin:0; padding:18px 24px 14px; }
.panel-heading, .tool-search, .settings-footer, .prompt-meta, .action-link { display:flex; align-items:center; }
.panel-heading, .tool-search { gap:10px; }
.panel-heading h2 { white-space:nowrap; margin-right:auto; font-size:16px; }
.panel-heading .el-button :deep(span), .action-link { gap:5px; }
.query { width: min(210px, 42%); min-width:0; }
.tool-search { margin-top:14px; flex-wrap:wrap; justify-content:space-between; }
.tool-search .query { flex:1 0 140px; max-width:230px; }
.settings-body { flex:1; min-height:0; overflow:auto; overscroll-behavior:contain; padding:2px 24px 18px; }
.settings-body :deep(.list-scroll) { overflow:visible; scrollbar-gutter:auto; }
.settings-body :deep(.reference-cards) { padding-inline:3px; }
.settings-body :deep(.reference-grid) { padding-bottom:6px; grid-template-columns:repeat(auto-fit,minmax(min(100%,268px),1fr)); }
.settings-body :deep(.el-textarea__inner) { line-height:1.8; font-size:14px; padding:13px 16px; color:var(--text); }
.global-section { border:1px solid var(--line); border-radius:9px; margin-bottom:20px; background:var(--surface-subtle); }
.global-toggle { position:sticky; top:0; z-index:1; width:100%; display:flex; align-items:center; gap:8px; border:none; border-radius:8px; padding:11px 12px; background:var(--surface-subtle); color:var(--text); font-size:14px; }
.global-toggle:hover { background:var(--surface-hover); }
.global-toggle svg { color:var(--muted); transition:transform .14s ease; }
.global-toggle[aria-expanded=true] svg { transform:rotate(90deg); }
.global-toggle strong { font-weight:600; }
.global-toggle .readonly { margin-left:auto; font-size:12px; color:var(--muted); }
.global-content { padding:6px 10px 9px; }
.global-rules { white-space:pre-wrap; overflow-wrap:anywhere; font-size:13px; line-height:1.75; padding:0 8px 6px; max-height:190px; overflow:auto; }
.global-content .empty-group { padding:12px; border:none; }
.global-section .count { background:var(--surface-pressed); }
.global-content :deep(.capability-catalog) { padding-bottom:0; }
.settings-body > section > h3 { margin-bottom:10px; }
h3 { display:flex; align-items:center; gap:8px; font-weight:600; font-size:14px; margin:0 0 6px; }
h3 span, .count { border-radius:6px; padding:0 6px; background:var(--surface-muted); color:var(--muted); font-size:12px; font-weight:500; line-height:20px; }
.action-link { color:var(--accent); background:transparent; border:0; border-radius:5px; padding:3px 4px; }
.action-link:not(:disabled):hover { background:var(--soft); }
.action-link:disabled { color:var(--muted); cursor:default; }
.empty-group { padding:28px 12px; text-align:center; color:var(--muted); border:1px dashed var(--line); border-radius:10px; }
.directory-skill { border:1px solid var(--line); border-radius:10px; padding:12px 15px; margin:8px 3px; }
.directory-skill .action-link { min-width:0; overflow-wrap:anywhere; font-size:12px; text-align:left; }
.directory-skill .action-link svg { flex:none; }
.settings-footer { justify-content:flex-end; }
.settings-footer span { margin-right:auto; text-align:left; font-size:12px; color:var(--palette-red); }
.prompt-meta { margin-top:8px; font-size:12px; color:var(--muted); }
.prompt-meta span { margin-left:auto; }
.prompt-meta .error { color:var(--palette-red); }
@container (max-width:640px) {
  .configuration-layout { grid-template-columns:minmax(0,1fr); grid-template-rows:auto minmax(0,1fr); }
  .configuration-navigation { border:0; padding:0 10px; background:transparent; }
  .configuration-section-list { gap:0; }
  .split { border:0; margin:0; padding:0; }
  .configuration-heading { padding:14px 14px 10px; }
  .settings-body { padding:2px 14px 14px; }
  .panel-heading { flex-wrap:wrap; }
  .query { width:100%; order:3; }
  .tool-search .query { max-width:none; }
  .tool-search :deep(.page-segments) { max-width:100%; }
}
@media (max-width:760px) {
  .scope-header { flex-direction:column; align-items:stretch; gap:4px; }
  .scope-name { max-width:none; }
  .scope-hint { margin:0 calc(var(--project-padding) - 50px) 0 30px; padding:0; border:0; font-size:12px; }
}
@media (max-height:540px) {
  .configuration-content { overflow:auto; }
  .settings-body { flex:none; overflow:visible; }
}
</style>
