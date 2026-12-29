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
                :aria-label="'返回' + item.name + '调试'" title="继续调试">调试中</RouterLink>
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

<style scoped src="./projectHome.css"></style>
