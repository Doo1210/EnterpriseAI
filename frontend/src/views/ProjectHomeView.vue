<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Settings2, Tags, ArrowDownWideNarrow, Check, ChevronDown, Copy, Download, Ellipsis, FileUp, FolderOpen,
  GitFork, Info, Pencil, Plus, Search, SearchX, Trash2 } from 'lucide-vue-next'
import ListPagination from '@/components/ListPagination.vue'
import ProjectIcon from '@/components/ProjectIcon.vue'
import ProjectLauncher from '@/components/ProjectLauncher.vue'
import ProjectRecordDialog from '@/components/ProjectRecordDialog.vue'
import StudioAgentSettings from '@/components/StudioAgentSettings.vue'
import { useListPaging } from '@/useListPaging'
import { usePlatformStore } from '@/stores/platform'
import { useDevelopmentStore, type Project } from '@/stores/development'
import { debugLink, projectLink } from '@/pluginProjects'

const router = useRouter()
const store = useDevelopmentStore()
const studio = store.forMember(usePlatformStore().currentUser.id)
const home = studio.home
const launcher = ref<InstanceType<typeof ProjectLauncher>>()
const record = ref<InstanceType<typeof ProjectRecordDialog>>()
const globalSettings = ref<InstanceType<typeof StudioAgentSettings>>()
const orderLabels = { recent: '最近打开', name: '项目名称' }
const byName = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' })
const query = computed(() => home.query.trim().toLowerCase())
const filtered = computed(() => studio.projects.filter(item => !query.value ||
  [item.name, item.description, item.repository?.url ?? '']
    .some(value => value.toLowerCase().includes(query.value)))
  .sort((a, b) => home.order === 'name' ? byName.compare(a.name, b.name) : b.lastOpened - a.lastOpened))
const paging = useListPaging({ directory: 'development-home', total: () => filtered.value.length,
  filters: () => [home.query, home.order], rows: true })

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
function action(item: Project, command: string) {
  if (command === 'versions') return router.push({ ...projectLink(item.id), query: { tab: 'versions' } })
  if (command === 'info' || command === 'rename' || command === 'delete' || command === 'copy' || command === 'export')
    record.value?.open(item, command)
}
</script>

<template>
  <section class="project-home" aria-label="插件项目首页">
    <div class="home-content">
      <header class="launch-heading">
        <svg class="mark" width="42" height="42" viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <path d="M4 32 24 22 44 32 24 43Z" fill="currentColor" opacity=".18"/>
          <path d="M4 25 24 15 44 25 24 36Z" fill="currentColor" opacity=".48"/>
          <path d="M4 18 24 7 44 18 24 29Z" fill="currentColor"/>
          <path d="m20 15-5 3 5 3m8-6 5 3-5 3m-3-7-2 8" stroke="white" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/>
        </svg>
        <h1>项目空间</h1>
        <button class="global-settings" aria-haspopup="dialog" @click="globalSettings?.open()"><Settings2 :size="17" />全局配置</button>
      </header>
      <nav class="launch-actions" aria-label="项目操作">
        <button class="theme-primary" aria-label="新建项目" @click="launcher?.open('create')">
          <span class="symbol"><Plus /></span><span>新建项目<small>从空白项目开始</small></span>
        </button>
        <button aria-label="导入项目" @click="launcher?.open('import')">
          <span class="symbol"><FileUp /></span><span>导入项目<small>从本机或工作空间导入源码包</small></span>
        </button>
        <button aria-label="克隆仓库" @click="launcher?.open('clone')">
          <span class="symbol"><GitFork /></span><span>克隆仓库<small>从 Git 仓库创建副本</small></span>
        </button>
      </nav>
      <div class="catalog-bar">
        <h2>我的项目</h2>
        <span class="total" role="status" :aria-label="'共 ' + filtered.length + ' 个项目'">{{ filtered.length }}</span>
        <el-input v-model="home.query" placeholder="搜索项目名称或描述" aria-label="搜索项目" :prefix-icon="Search" clearable />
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
      <div :ref="paging.bind" class="projects">
        <article v-for="item in paging.slice(filtered)" :key="item.id" data-list-item>
          <ProjectIcon :type="item.type" />
          <div class="file-info">
            <div class="name-line">
              <RouterLink class="project-link" :to="projectLink(item.id)" :aria-label="'打开' + item.name" :title="item.name">{{ item.name }}</RouterLink>
              <RouterLink v-if="item.running && item.debug.debugging" class="live" :to="debugLink(item.id)"
                :aria-label="'返回' + item.name + '调试'" title="在工作区继续调试">调试中</RouterLink>
            </div>
            <small :title="item.description || item.repository?.url">{{ item.description || item.repository?.url || '暂无项目描述' }}</small>
          </div>
          <time :datetime="new Date(item.lastOpened).toISOString()" :title="'最近打开 ' + new Date(item.lastOpened).toLocaleString()">
            {{ lastOpened(item.lastOpened) }}
          </time>
          <el-dropdown class="project-actions" trigger="click" placement="bottom-end" @command="(key: string) => action(item, key)">
            <button class="icon-button" :aria-label="item.name + '更多操作'" title="更多操作"><Ellipsis :size="18" /></button>
            <template #dropdown><el-dropdown-menu>
              <el-dropdown-item command="info"><Info :size="15" />项目信息</el-dropdown-item>
              <el-dropdown-item command="rename"><Pencil :size="15" />重命名</el-dropdown-item>
              <el-dropdown-item command="copy"><Copy :size="15" />复制项目</el-dropdown-item>
              <el-dropdown-item command="versions" divided><Tags :size="15" />版本管理</el-dropdown-item>
              <el-dropdown-item command="export"><Download :size="15" />导出项目</el-dropdown-item>
              <el-dropdown-item command="delete" divided style="color:var(--palette-red)"><Trash2 :size="15" />删除项目</el-dropdown-item>
            </el-dropdown-menu></template>
          </el-dropdown>
        </article>
        <div v-if="!filtered.length" class="empty">
          <component :is="query ? SearchX : FolderOpen" :size="30" :stroke-width="1.6" />
          <strong>{{ query ? '未找到匹配的项目' : '还没有项目' }}</strong>
          <span>{{ query ? '换个项目名称或描述试试' : '新建项目、导入项目或克隆仓库，开始开发' }}</span>
        </div>
      </div>
      <ListPagination :paging="paging" />
    </div>
    <ProjectLauncher ref="launcher" />
    <ProjectRecordDialog ref="record" />
    <StudioAgentSettings ref="globalSettings" />
  </section>
</template>

<style scoped>
.project-home { height:100%; display:flex; justify-content:center; overflow:auto; }
.home-content { width:min(908px,100%); min-height:min(440px,100dvh); padding:clamp(30px,8vh,100px) 24px 24px; display:flex; flex-direction:column; }
.launch-heading, .global-settings, .launch-actions button, .catalog-bar, .order, article, .name-line, .live { display:flex; align-items:center; }
.launch-heading { gap:10px; margin-bottom:26px; }
.mark { color:var(--accent); margin-left:-3px; }
h1,h2 { margin:0; line-height:1.3; color:var(--text); }
h1 { font-size:26px; font-weight:650; letter-spacing:.02em; }
h2 { font-size:17px; font-weight:625; }
.global-settings { margin-left:auto; border:0; background:transparent; padding:7px 4px; color:var(--text-secondary); gap:7px; font-size:13px; font-weight:550; border-radius:6px; }
.global-settings:hover { color:var(--accent); background:var(--soft); }
.launch-actions { display:grid; gap:14px; grid-template-columns:repeat(3,minmax(0,1fr)); }
.launch-actions button { height:86px; gap:14px; padding:0 18px; border-radius:12px; font-size:16px; font-weight:600; text-align:left; }
.symbol { display:grid; place-items:center; width:38px; height:38px; border-radius:10px; background:var(--surface-muted); flex:none; color:var(--text-secondary); }
.symbol svg { width:21px; height:21px; stroke-width:1.8; }
.launch-actions small { display:block; margin-top:4px; color:var(--muted); font-size:12px; font-weight:400; }
.theme-primary .symbol { color:inherit; background:color-mix(in srgb,currentColor 16%,transparent); }
.theme-primary small { color:inherit; opacity:.88; }
.launch-actions button:not(.theme-primary) { background:var(--surface); border:1px solid var(--line); color:var(--text); box-shadow:0 2px 4px #15265406; }
.launch-actions button:not(.theme-primary):hover { border-color:var(--accent); background:var(--surface-subtle); }
.launch-actions button:not(.theme-primary):hover .symbol { color:var(--accent); background:var(--soft); }
.catalog-bar { margin-top:clamp(28px,5vh,50px); gap:10px; padding-bottom:14px; border-bottom:1px solid var(--line); }
.total { padding:1px 7px; font-size:12px; font-weight:550; border-radius:7px; color:var(--muted); background:var(--surface-muted); font-variant-numeric:tabular-nums; }
.el-input { margin-left:auto; width:214px; font-size:13px; }
.catalog-bar :deep(.el-input__wrapper.is-focus) { box-shadow:0 0 0 1px var(--accent) inset, 0 0 0 2px var(--soft); }
.catalog-bar :deep(.el-input__wrapper.is-focus .el-input__inner:focus-visible) { outline:none; }
.order { height:32px; gap:6px; padding:0 9px; color:var(--text-secondary); font-size:13px; background:var(--surface); border:1px solid var(--line); border-radius:8px; }
.order:hover { background:var(--surface-subtle); border-color:var(--line-strong); }
.projects { min-height:0; overflow:auto; overscroll-behavior:contain; }
article { position:relative; gap:14px; min-height:74px; padding:8px 4px 8px 9px; border-bottom:1px solid var(--line); }
article:hover,article:focus-within { background:var(--surface-subtle); }
.file-info { flex:1; min-width:0; display:grid; grid-template-columns:minmax(0,1fr); gap:4px; }
.name-line { gap:10px; }
.project-link, .file-info small { overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
.project-link { font-size:15px; font-weight:600; }
.project-link::after { content:""; position:absolute; inset:0; border-radius:7px; }
.project-link:focus-visible { outline:none; }
.project-link:focus-visible::after { outline:2px solid var(--accent); outline-offset:-2px; }
article:has(.project-link:hover) .project-link { color:var(--accent); }
.live, .project-actions { position:relative; flex:none; }
.live { border-radius:6px; padding:2px 7px; gap:5px; color:#127354; background:#e6f7ef; font-size:11px; white-space:nowrap; }
.live::before { content:""; width:6px; height:6px; border-radius:50%; background:#18a777; }
.live:hover { background:#caf2e0; }
.file-info small { font-size:12px; color:var(--muted); }
time { margin-right:8px; font-size:13px; color:var(--muted); white-space:nowrap; }
.empty { display:grid; justify-items:center; padding:clamp(22px,6vh,62px) 4px; gap:8px; color:var(--muted); font-size:13px; text-align:center; }
.empty strong { font-weight:600; font-size:15px; color:var(--text); }
.empty svg { color:var(--hint); margin-bottom:6px; }
@media (max-height:780px) {
  .home-content { padding-top:clamp(18px,4vh,32px); }
  .launch-heading { margin-bottom:18px; }
  .launch-actions button { height:76px; }
  .catalog-bar { margin-top:24px; }
  article { min-height:64px; }
}
@media (max-width:800px) {
  .launch-actions button { padding:0 12px; gap:10px; font-size:15px; }
  .launch-actions .symbol { width:32px; height:32px; }
}
@media (max-width:700px) {
  .home-content { padding:26px 16px 16px; }
  .launch-heading { margin-bottom:18px; gap:6px; }
  .mark { width:32px; height:32px; }
  h1 { font-size:21px; }
  h2 { font-size:16px; }
  .global-settings { padding:6px 0; gap:4px; font-size:12px; }
  .launch-actions { gap:8px; }
  .launch-actions button { flex-direction:column; justify-content:center; gap:6px; height:72px; font-size:14px; padding:0 4px; }
  .launch-actions small { display:none; }
  .launch-actions .symbol { background:transparent; height:22px; }
  .catalog-bar { flex-wrap:wrap; gap:8px; margin-top:24px; padding-bottom:10px; }
  .catalog-bar .el-dropdown { margin-left:auto; }
  .el-input { width:100%; order:3; }
  .order { border:none; padding-right:0; }
  article { padding:8px 0; gap:9px; min-height:66px; }
  article .icon-button { width:26px; padding:2px; }
  .project-icon { width:32px; height:32px; }
  .name-line { gap:5px; }
  .project-link { font-size:14px; }
  .live { padding:2px 5px; }
  time { font-size:11px; margin:0; }
}
@media (max-width:370px) {
  .home-content { padding-inline:12px; }
  .project-icon { width:28px; height:28px; }
}
@media (max-height:510px) {
  .home-content { min-height:480px; padding-top:12px; }
  .launch-heading { margin-bottom:12px; }
  .catalog-bar { margin-top:14px; }
}
</style>
