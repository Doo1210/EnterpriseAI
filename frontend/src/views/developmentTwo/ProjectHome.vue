<script setup lang="ts">
import { computed, nextTick, onUnmounted, reactive, ref } from 'vue'
import { ArrowDownWideNarrow, ArrowRight, ArrowUpRight, Bot, Check, ChevronDown, CircleAlert, Copy, Download, Ellipsis, Eye, History, MessageSquareText, PanelLeft, Plus, Puzzle,
  ArrowUp, FileCheck2, FileUp, FolderOpen, LayoutTemplate, Pencil, Search, SearchX, ShoppingCart, Sparkles, Trash2, Workflow, Wrench } from 'lucide-vue-next'
import ListPagination from '@/components/ListPagination.vue'
import { useListPaging } from '@/useListPaging'
import '@/components/projectDialogs.css'

import ProjectPreview from './ProjectPreview.vue'
import { objectKinds, type HomeObject, type ProjectRow, type Kind } from './projectHome'

type ProjectInfo = Pick<ProjectRow, 'name' | 'description'>
const templates = [
  { id: 'process', icon: Workflow, name: '工艺卡送审', content: '助理、技能、工具、工作流和工作台', description: '校核工艺参数，按偏差值分配复核与审批任务。' },
  { id: 'assistant', icon: Bot, name: '助理协作', content: '助理、技能和工具', description: '让工单分派助理按初筛规范检查工单，调用工具统计描述长度。' },
  { id: 'plugin', icon: Puzzle, name: '插件扩展', content: '工作台、资源扩展和会话扩展', description: '配置维修工作台、设备台账和工单摘要，预览各自的入口。' },
] as const
const dialogs = {
  blank: { title: '新建项目', icon: Plus, primary: '创建项目' },
  template: { title: '从模板创建', icon: LayoutTemplate, primary: '创建项目' },
  edit: { title: '编辑项目信息', icon: Pencil, primary: '保存' },
  copy: { title: '复制项目', icon: Copy, primary: '复制并打开' },
  remove: { title: '删除项目', icon: Trash2, primary: '确认删除' },
}
const orderLabels = { recent: '最近打开', name: '项目名称' }
type Action = keyof typeof dialogs
type Template = typeof templates[number]
const props = defineProps<{
  projects: ProjectRow[]
  home: { query: string; order: keyof typeof orderLabels; request:string }
  importError: string
}>()
const emit = defineEmits<{
  open: [id: string]
  generate: []
  jump: [id:string, action:'chat'|'edit'|'agent'|'manual', objectId?:string]
  create: [project: ProjectInfo & { template: Template['id'] | 'blank'; copyId?: string; layout:'editor'|'agent' }]
  update: [project: ProjectInfo & { id: string }]
  remove: [id: string]
  export: [id: string]
  import: [file: File]
}>()

const examples = [
  { name:'插件自检', icon:Puzzle, text:'做一个插件自检助理，读取文本文件，检查插件依赖，再生成自检报告。' },
  { name:'采购审批', icon:ShoppingCart, text:'做一个采购审批助理，核对采购申请，金额超过 5000 元转主管审批，否则直接通过，并提供采购工作台。' },
  { name:'设备报修', icon:Wrench, text:'开发一个设备报修助理，先检查故障描述，再按优先级派单，优先级大于 2 时紧急派单，否则排队处理。' },
  { name:'合同审查', icon:FileCheck2, text:'我想做一个合同审查助理，检查必填条款和风险项，在会话侧栏展示审查结果。' },
]
const scenario = ref<HTMLTextAreaElement>()
function fillExample(text:string) {
  props.home.request = text
  nextTick(() => {
    scenario.value?.focus()
    scenario.value?.setSelectionRange(text.length, text.length)
  })
}
function enterScenario(event:KeyboardEvent) {
  if (event.isComposing || event.keyCode===229) return
  event.preventDefault()
  if (!event.repeat && props.home.request.trim()) emit('generate')
}

const byName = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' })
const query = computed(() => props.home.query.trim().toLowerCase())
const previewId = ref('')
const recent = computed(() => props.projects.reduce<ProjectRow|undefined>((recent,p) =>
  !recent || p.lastOpened > recent.lastOpened ? p : recent,undefined))
const featured = computed(() => props.projects.find(p => p.id === previewId.value) ?? recent.value)
const continueLabel = { editor:'继续编辑', agent:'继续对话', manual:'继续调试', chat:'继续联调' }
const activityLabel = { editor:'上次编辑', agent:'开发会话', manual:'手动调试', chat:'对话联调' }
function resume(item:ProjectRow) {
  if (item.activity === 'manual') emit('jump',item.id,'manual')
  else emit('open',item.id)
}
function preview(id:string, event:MouseEvent) {
  previewId.value = id
  const button = event.currentTarget as HTMLElement
  button.closest('.object-home')?.scrollTo({top:0, behavior:'instant'})
}
function matchingObjects(item:ProjectRow) {
  if (!query.value) return []
  return item.objects.filter(o => [o.name, o.type, objectKinds[o.kind].label]
    .some(s => s?.toLowerCase().includes(query.value)))
}
function counts(objects:HomeObject[]) {
  return (Object.keys(objectKinds) as Kind[]).map(kind => ({
    ...objectKinds[kind], count:objects.filter(o => o.kind === kind).length,
  })).filter(row=>row.count)
}
const filtered = computed(() => props.projects.filter(item => !query.value ||
  [item.name, item.description].some(value => value.toLowerCase().includes(query.value)) || matchingObjects(item).length)
  .sort((a, b) => props.home.order === 'name' ? byName.compare(a.name, b.name) : b.lastOpened - a.lastOpened))
const paging = useListPaging({ directory: 'development-two-home', total: () => filtered.value.length,
  filters: () => [props.home.query, props.home.order], rows: true })

const now = ref(Date.now())
const clock = window.setInterval(() => { now.value = Date.now() }, 60000)
onUnmounted(() => window.clearInterval(clock))
function lastOpened(time: number) {
  const minutes = Math.floor((now.value - time) / 60000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return minutes + ' 分钟前'
  if (minutes < 1440) return Math.floor(minutes / 60) + ' 小时前'
  if (minutes < 2880) return '昨天'
  return Math.floor(minutes / 1440) + ' 天前'
}

const fileInput = ref<HTMLInputElement>()
function importProject(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) emit('import', file)
}

const visible = ref(false)
const action = ref<Action>('blank')
const source = ref<ProjectRow>()
const template = ref<Template>(templates[0])
const form = reactive({ name: '', description: '' })
const layout = ref<'editor'|'agent'>('editor')
const touched = ref(false)
const dialog = computed(() => dialogs[action.value])
const taken = (name: string, except?: string) => props.projects.some(item =>
  item.id !== except && item.name.toLowerCase() === name.toLowerCase())
const nameError = computed(() => {
  const name = form.name.trim()
  if (!name) return touched.value ? '请输入项目名称。' : ''
  return taken(name, action.value === 'edit' ? source.value?.id : undefined) ? '项目名称已存在，请换一个名称。' : ''
})
const ready = computed(() => action.value === 'remove' || (!!form.name.trim() && !nameError.value))
function nextName(name: string) {
  if (!taken(name)) return name
  let suffix = ' 副本'
  for (let n = 2; taken(name.slice(0, 24 - suffix.length) + suffix); n++) suffix = ' 副本 ' + n
  return name.slice(0, 24 - suffix.length) + suffix
}
function chooseTemplate(item: Template) {
  // 切换模板时只替换默认值，保留用户已输入的项目名和说明。
  if (!form.name || form.name === nextName(template.value.name)) form.name = nextName(item.name)
  if (!form.description || form.description === template.value.description) form.description = item.description
  template.value = item
}
function open(actionName: Action | 'export', item?: ProjectRow) {
  if (actionName === 'export') {
    if (item) emit('export', item.id)
    return
  }
  layout.value = 'editor'
  action.value = actionName
  source.value = item
  touched.value = false
  form.name = item ? actionName === 'copy' ? nextName(item.name) : item.name : ''
  form.description = item?.description || ''
  if (actionName === 'template') chooseTemplate(templates[0])
  visible.value = true
}
function submit() {
  touched.value = true
  if (!visible.value || !ready.value) return
  const info = { name: form.name.trim(), description: form.description.trim() }
  const id = source.value?.id
  visible.value = false
  if (action.value === 'remove') {
    if (id) emit('remove', id)
  } else if (action.value === 'edit') {
    if (id) emit('update', { id, ...info })
  } else {
    emit('create', { ...info, layout:layout.value, template: action.value === 'template' ? template.value.id : 'blank',
      ...(action.value === 'copy' && { copyId: id }) })
  }
}
</script>

<template>
  <section :ref="paging.bind" class="project-home object-home" aria-label="开发项目首页">
    <div class="home-content">
      <header class="launch-heading">
        <h1>项目空间</h1>
        <el-input class="project-search" v-model="home.query" placeholder="搜索项目或开发对象" aria-label="搜索项目"
          :prefix-icon="Search" clearable @keydown.esc="home.query=''"/>
        <nav class="launch-actions" aria-label="项目操作">
          <button class="upload" aria-label="导入项目" title="导入项目 JSON" @click="fileInput?.click()"><FileUp/>导入项目</button>
          <button class="secondary" aria-label="从模板创建" @click="open('template')"><LayoutTemplate/>从模板创建</button>
          <button class="secondary" aria-label="新建项目" @click="open('blank')"><Plus/>新建项目</button>
          <input ref="fileInput" type="file" hidden accept=".json,application/json" @change="importProject" />
        </nav>
      </header>
      <p v-if="importError" class="import-error" role="alert"><CircleAlert :size="15" />{{ importError }}</p>
      <form class="scenario-composer" v-if="!query" aria-label="用 Agent 创建项目" @submit.prevent="emit('generate')">
        <div class="scenario-title">
          <label for="dev-request"><Sparkles :size="18"/>想开发什么场景？</label>
          <span title="按本地规则拆解场景，项目仅保留在当前页面内">Agent · 本地模拟</span>
        </div>
        <textarea id="dev-request" ref="scenario" v-model="home.request" aria-label="开发场景" maxlength="1500" rows="2"
          placeholder="描述业务需求和处理规则，Agent 会先查找资源库，复用可用的技能、工具和工作流，再创建缺少的对象。"
          @keydown.enter.exact="enterScenario"></textarea>
        <div class="scenario-actions">
          <div class="scenario-examples" role="group" aria-label="填入场景示例">
            <span>试试</span>
            <button v-for="item in examples" :key="item.name" type="button" :title="item.text" @click="fillExample(item.text)">
              <component :is="item.icon" :size="14"/>{{item.name}}
            </button>
          </div>
          <span v-if="home.request.length > 1200" class="scenario-count">{{home.request.length}} / 1500</span>
          <span v-else class="scenario-shortcut">Shift + Enter 换行</span>
          <button type="submit" class="theme-primary generate" :disabled="!home.request.trim()">生成项目<ArrowUp :size="16"/></button>
        </div>
      </form>
      <section class="spotlight" aria-label="继续开发" v-if="featured && !query">
        <div class="spot-info">
          <div class="eyebrow">
            <History :size="15" v-if="featured.id===recent?.id"/><Eye v-else :size="15"/>
            {{ featured.id===recent?.id ? '最近打开' : '项目预览' }}
            <span>·</span>{{ lastOpened(featured.lastOpened) }}
            <span v-if="featured.dirty" class="dirty">未保存</span>
          </div>
          <h2 :title="featured.name">{{featured.name}}</h2>
          <div class="activity" v-if="featured.activityName">
            <span>{{ activityLabel[featured.activity] }}</span>
            <b :title="featured.activityName">{{featured.activityName}}</b>
          </div>
          <div class="activity" v-else>{{featured.count ? featured.count + ' 个开发对象' : '空白项目'}}</div>
          <div class="spot-actions">
            <button class="theme-primary" @click="resume(featured)">
              {{featured.count || featured.activity!=='editor' ? continueLabel[featured.activity] : '进入项目'}}<ArrowRight/>
            </button>
            <button v-if="featured.activity==='chat'" class="secondary" @click="emit('jump',featured.id,'edit')">
              <PanelLeft/>打开编辑器
            </button>
            <button v-else-if="featured.assistantId" class="secondary" @click="emit('jump',featured.id,'chat',featured.assistantId)">
              <MessageSquareText/>对话联调
            </button>
            <button v-else-if="featured.layout==='agent'" class="secondary" @click="emit('jump',featured.id,'edit')">
              <PanelLeft/>打开编辑器
            </button>
            <button v-else class="secondary" @click="emit('jump',featured.id,'agent')"><MessageSquareText/>开发会话</button>
          </div>
        </div>
        <ProjectPreview :key="featured.id" :item="featured" @edit="emit('jump',featured.id,'edit',$event)" />
      </section>
      <div class="catalog-bar">
        <h2>{{ query ? '搜索结果' : '我的项目' }}</h2>
        <span class="total" role="status" :aria-label="'共 ' + filtered.length + ' 个项目'">{{ filtered.length }}</span>
        <el-dropdown trigger="click" placement="bottom-end" @command="(key: keyof typeof orderLabels) => home.order = key">
          <button class="order" :aria-label="'排序方式，' + orderLabels[home.order]">
            <ArrowDownWideNarrow :size="16" />{{ orderLabels[home.order] }}<ChevronDown :size="14" />
          </button>
          <template #dropdown><el-dropdown-menu>
            <el-dropdown-item v-for="(label, key) in orderLabels" :key="key" :command="key">
              <Check :size="15" :style="{ visibility: home.order === key ? 'visible' : 'hidden' }" />{{ label }}
            </el-dropdown-item>
          </el-dropdown-menu></template>
        </el-dropdown>
      </div>
      <div class="projects">
        <div class="columns" aria-hidden="true">
          <span>项目名称</span><span>开发对象</span><span>最近打开</span><span></span>
        </div>
        <article v-for="item in paging.slice(filtered)" :key="item.id" data-list-item>
          <div class="project-row">
          <span class="project-icon" :class="item.template" aria-hidden="true">
            <component :is="templates.find(t => t.id === item.template)?.icon || FolderOpen" :size="19" />
          </span>
          <div class="file-info">
            <div class="name-line">
              <button class="project-link" :aria-label="'打开' + item.name" :title="item.name" @click="emit('open', item.id)">{{ item.name }}</button>
              <span v-if="item.dirty" class="dirty" title="有未保存的修改">未保存</span>
            </div>
            <small :title="item.description">{{ item.description || '暂无项目描述' }}</small>
          </div>
          <div class="object-count" :aria-label="item.count+' 个对象'">
            <span v-for="c of counts(item.objects)" :key="c.label" :title="c.count+' 个'+c.label">
              <component :is="c.icon" :size="15" :style="{color:c.color}"/>{{c.count}}
            </span>
            <small>{{ item.count ? item.count+' 个对象' : '空白项目' }}</small>
          </div>
          <time :datetime="new Date(item.lastOpened).toISOString()" :title="'最近打开 ' + new Date(item.lastOpened).toLocaleString()">
            {{ lastOpened(item.lastOpened) }}
          </time>
          <div class="row-actions">
            <button v-if="!query" class="view-project" :aria-label="'预览'+item.name" :aria-pressed="item.id===featured?.id"
              :title="'在上方预览'+item.name" @click="preview(item.id,$event)"><Eye :size="15"/><span>预览</span></button>
            <el-dropdown class="project-actions" trigger="click" placement="bottom-end" @command="(key: Action | 'export') => open(key, item)">
            <button class="icon-button" :aria-label="item.name + '更多操作'" title="更多操作"><Ellipsis :size="18" /></button>
            <template #dropdown><el-dropdown-menu>
              <el-dropdown-item command="edit"><Pencil :size="15" />编辑项目信息</el-dropdown-item>
              <el-dropdown-item command="copy"><Copy :size="15" />复制项目</el-dropdown-item>
              <el-dropdown-item command="export"><Download :size="15" />导出项目</el-dropdown-item>
              <el-dropdown-item command="remove" divided class="danger-action"><Trash2 :size="15" />删除项目</el-dropdown-item>
            </el-dropdown-menu></template>
          </el-dropdown>
          </div>
          </div>
          <div class="results" v-if="query && matchingObjects(item).length">
            <button v-for="o in matchingObjects(item)" :key="o.id" :aria-label="'编辑'+o.name"
              :title="o.name" @click="emit('jump',item.id,'edit',o.id)">
              <component :is="objectKinds[o.kind].icon" :size="15" :style="{color:objectKinds[o.kind].color}"/>
              <small>{{o.type || objectKinds[o.kind].label}}</small>
              <span>{{o.name}}</span><ArrowUpRight :size="13"/>
            </button>
          </div>
        </article>
        <div v-if="!filtered.length" class="empty">
          <component :is="query ? SearchX : FolderOpen" :size="30" :stroke-width="1.6" />
          <strong>{{ query ? '未找到匹配的项目' : '还没有项目' }}</strong>
          <span>{{ query ? '换个项目名或对象名试试' : '新建一个项目，或从模板开始配置开发对象。' }}</span>
        </div>
      </div>
      <ListPagination :paging="paging" />
    </div>
    <el-dialog v-model="visible" :title="dialog.title" class="project-dialog" width="min(520px,94vw)"
      align-center append-to-body destroy-on-close :close-on-click-modal="false">
      <template #header="{ titleId }">
        <h2 :id="titleId" class="dialog-title" :class="{ danger: action === 'remove' }">
          <component :is="dialog.icon" :size="19" />{{ dialog.title }}
        </h2>
      </template>
      <template v-if="action === 'remove'">
        删除「{{ source?.name }}」及其中的 {{ source?.count }} 个开发对象？{{ source?.dirty ? '未保存的修改也会丢失。' : '' }}此操作无法撤销。
      </template>
      <form v-else class="project-form" @submit.prevent="submit">
        <div v-if="action === 'template'" class="templates" role="group" aria-label="项目模板">
          <button v-for="item in templates" :key="item.id" type="button" :aria-label="item.name" :aria-pressed="template.id === item.id"
            @click="chooseTemplate(item)">
            <component :is="item.icon" :size="19" />
            <span><b>{{ item.name }}</b><small>{{ item.content }}</small></span>
            <Check v-if="template.id === item.id" :size="16" />
          </button>
        </div>
        <label>
          <span class="field-title">项目名称</span>
          <el-input v-model="form.name" aria-label="项目名称" placeholder="输入项目名称" :maxlength="24"
            show-word-limit :autofocus="action !== 'template'" @blur="touched = true" />
          <span v-if="nameError" class="form-error" role="alert"><CircleAlert :size="15" />{{ nameError }}</span>
        </label>
        <label>
          <span class="field-title">项目描述 <span class="optional">选填</span></span>
          <el-input v-model="form.description" aria-label="项目描述" type="textarea" :rows="3" :maxlength="240" resize="none" placeholder="简要描述项目用途" />
        </label>
        <div v-if="action === 'blank' || action === 'template'">
          <span class="field-title">打开方式</span>
          <div class="start-modes" role="group" aria-label="打开方式">
            <button type="button" :aria-pressed="layout==='editor'" @click="layout='editor'">
              <PanelLeft :size="17"/>Editor <small>直接配置对象</small>
            </button>
            <button type="button" :aria-pressed="layout==='agent'" @click="layout='agent'">
              <MessageSquareText :size="17"/>Agent <small>从对话开始</small>
            </button>
          </div>
        </div>
        <p v-else-if="action === 'copy'" class="hint">新项目中的对象可以独立修改，原项目保持不变。</p>
      </form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button :type="action === 'remove' ? 'danger' : 'primary'" :disabled="!ready" @click="submit">{{ dialog.primary }}</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped src="./projectSpace.css"></style>
<style scoped>
.import-error { display:flex; align-items:center; gap:6px; font-size:13px; color:var(--palette-red); margin:12px 0 0; overflow-wrap:anywhere; }
.import-error svg, .templates svg { flex:none; }
.project-form { display:grid; grid-template-columns:minmax(0,1fr); gap:18px; }
.project-form .form-error { margin-top:7px; }
.project-form .hint { margin:0; }
.start-modes { display:flex; gap:8px }
.start-modes button { flex:1; display:flex; align-items:center; flex-wrap:wrap; gap:7px; padding:10px; background:var(--surface); color:var(--text-secondary); border:1px solid var(--line); border-radius:8px; font-size:13px; font-weight:550 }
.start-modes button:hover, .start-modes button[aria-pressed=true] { border-color:var(--accent); color:var(--accent); background:var(--soft) }
.start-modes small { color:var(--muted); font-size:12px; font-weight:400 }
.templates { display:grid; gap:8px; }
.templates button { display:flex; align-items:center; text-align:left; padding:10px 14px; gap:12px; border:1px solid var(--line); background:var(--surface); border-radius:9px; color:var(--text-secondary); }
.templates button:hover { border-color:var(--accent); }
.templates button[aria-pressed=true] { border-color:var(--accent); background:var(--soft); color:var(--accent); }
.templates span { flex:1; }
.templates b { font-size:14px; font-weight:600; }
.templates small { display:block; color:var(--muted); font-size:12px; }
@media (max-width:480px) {

  .templates button { padding:8px; gap:8px; }
  .templates small { font-size:11px; }
}
</style>
