<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { CircleAlert, Copy, Download, Info, Pencil, Trash2 } from 'lucide-vue-next'
import { ElMessage } from 'element-plus'
import ProjectIcon from './ProjectIcon.vue'
import { stopThread, useDevelopmentStore, type Project } from '@/stores/development'
import { usePlatformStore } from '@/stores/platform'
import { projectLink, packageProject, downloadProjectFile, suggestedProjectName, projectFileName } from '@/pluginProjects'
import { exportToDrive } from '@/projectTransfer'
import type { TransferItem } from '@/workspaceTransfer'
import type { WorkspaceDirectory } from '@/workspaceDirectory'
import WorkspaceTransferTree from './WorkspaceTransferTree.vue'
import FilterTabs from './FilterTabs.vue'
import { useRouter } from 'vue-router'
import './projectDialogs.css'

const dialogs = {
  info: { title: '项目信息', icon: Info },
  rename: { title: '重命名项目', icon: Pencil },
  copy: { title: '复制项目', icon: Copy },
  export: { title: '导出项目', icon: Download },
  delete: { title: '删除项目', icon: Trash2 },
}
const router = useRouter()
const store = useDevelopmentStore()
const studio = store.forMember(usePlatformStore().currentUser.id)
const visible = ref(false)
const mode = ref<keyof typeof dialogs>('info')
const project = shallowRef<Project>()
const options = [{ value: 'local', label: '下载到本机' }, { value: 'drive', label: '我的云盘' }] as const
const target = ref<'local' | 'drive'>('local')
const destination = ref<WorkspaceDirectory>({})
const items = ref<TransferItem[]>([])
const busy = ref(false)
const name = ref('')
const error = ref('')
const duplicate = computed(() => studio.projects.some(p => (mode.value === 'copy' || p !== project.value) && p.name === name.value.trim()))

function open(item: Project, operation: keyof typeof dialogs) {
  project.value = item
  target.value = 'local'
  destination.value = {}
  name.value = operation === 'copy' ? suggestedProjectName(item.name, studio.projects) : item.name
  mode.value = operation
  error.value = ''
  visible.value = true
}
defineExpose({ open })

async function confirm() {
  const item = project.value
  if (!item || busy.value || !store.canAccess(item)) return
  const value = name.value.trim()
  error.value = ''
  try {
    if (mode.value === 'delete') {
      item.threads.forEach(stopThread)
      item.running = false
      studio.projects.splice(studio.projects.indexOf(item), 1)
      ElMessage.success('项目已删除')
    } else if (mode.value === 'export') {
      busy.value = true
      const file = await packageProject(item)
      if (target.value === 'drive') {
        const filename = await exportToDrive(file, destination.value)
        ElMessage.success('已保存到我的云盘 · ' + filename)
      } else downloadProjectFile(file)
    } else {
      if (!value || duplicate.value || value === item.name) return
      if (mode.value === 'copy') {
        store.addProject({ name: value, description: item.description, bundle: item.bundle, type: item.type,
          tags: [...item.tags], bom: item.bom }, { source: item.source, folders: item.folders, binaries: item.binaries })
        studio.home.query = ''
        ElMessage.success('已创建独立副本「' + value + '」')
      } else {
        item.name = value
        ElMessage.success('项目已重命名')
      }
    }
    visible.value = false
  } catch (e) { error.value = (e as Error).message }
  finally { busy.value = false }
}
</script>

<template>
  <el-dialog v-model="visible" class="project-dialog" width="min(510px,94vw)" :show-close="!busy" :close-on-press-escape="!busy" align-center
    append-to-body destroy-on-close :close-on-click-modal="mode === 'info'" :title="dialogs[mode].title">
    <template #header="{ titleId }">
      <h2 :id="titleId" class="dialog-title" :class="{ danger: mode === 'delete' }">
        <component :is="dialogs[mode].icon" :size="19" />{{ dialogs[mode].title }}
      </h2>
    </template>
    <template v-if="project">
      <template v-if="mode === 'info'">
        <div class="summary">
          <ProjectIcon :type="project.type" />
          <div><strong>{{ project.name }}</strong><span>v{{ project.version }}</span></div>
        </div>
        <p v-if="project.description" class="description">{{ project.description }}</p>
        <dl>
          <dt>所属空间</dt><dd>个人项目空间</dd>
          <dt>项目内容</dt><dd>{{ Object.keys(project.source).length }} 个文件 · {{ project.threads.length }} 个开发会话</dd>
          <template v-if="project.repository">
            <dt>来源仓库</dt><dd>{{ project.repository.url }}</dd>
            <dt>克隆分支</dt><dd>{{ project.repository.branch }}</dd>
          </template>
          <dt>最近打开</dt><dd>{{ new Date(project.lastOpened).toLocaleString('zh-CN', { hour12: false }) }}</dd>
          <dt>窗口布局</dt><dd>{{ project.layout === 'editor' ? 'Editor' : 'Agent' }}</dd>
          <dt>版本记录</dt><dd>{{ project.releases.length ? '共 ' + project.releases.length + ' 个版本，最新 v' + project.releases[0].snapshot.version : '尚未创建版本' }}</dd>
        </dl>
      </template>
      <template v-else-if="mode === 'export'">
        <div class="summary"><ProjectIcon :type="project.type" /><div><strong>{{ projectFileName(project.name) }}.zip</strong>
          <span>包含当前源码和项目文件，含未保存的修改</span></div></div>
        <p class="hint">不包含开发会话、工作空间引用、依赖缓存、构建产物和本地环境变量文件。</p>
        <FilterTabs v-model="target" :options="options" label="导出位置" @update:model-value="error = ''" />
        <div v-if="target === 'drive'" class="export-tree">
          <WorkspaceTransferTree v-model:items="items" v-model:target="destination" :root="{}" :source="false" :moving="false" />
          <p class="hint">保存独立的源码包，项目后续修改不会同步到云盘。</p>
        </div>
      </template>
      <form v-else-if="mode === 'rename' || mode === 'copy'" @submit.prevent="confirm">
        <label><span class="field-title">项目名称</span>
          <el-input v-model="name" aria-label="项目名称" placeholder="输入项目名称" maxlength="24" show-word-limit autofocus />
        </label>
        <p v-if="duplicate" role="alert" class="form-error"><CircleAlert :size="15" />项目名称已存在</p>
        <p v-if="mode === 'copy'" class="hint">复制「{{ project.name }}」当前的项目文件和修改，不复制开发会话、调试和提交记录。</p>
        <p v-else class="hint">仅修改项目名称，源码文件和插件清单保持不变。</p>
      </form>
      <template v-else>
        <strong>确定删除「{{ project.name }}」？</strong>
        <p>此项目的全部源码、开发会话、版本记录和个人调试数据将一并删除，无法恢复。</p>
        <div class="kept">工作空间的原件、已导出的源码包和其他项目不受影响。</div>
      </template>
      <p v-if="error" class="form-error" role="alert"><CircleAlert :size="15" />{{ error }}</p>
    </template>
    <template #footer>
      <el-button :disabled="busy" @click="visible = false">{{ mode === 'info' ? '关闭' : '取消' }}</el-button>
      <el-button v-if="mode === 'info' && project" type="primary" @click="router.push(projectLink(project.id))">打开项目</el-button>
      <el-button v-else-if="mode === 'delete'" type="danger" @click="confirm">删除项目</el-button>
      <el-button v-else-if="mode === 'export'" type="primary" :loading="busy" @click="confirm">{{ target === 'local' ? '下载源码包' : '保存到云盘' }}</el-button>
      <el-button v-else type="primary" :disabled="!name.trim() || name.trim() === project?.name || duplicate" @click="confirm">{{ mode === 'copy' ? '创建副本' : '保存' }}</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.summary { display:flex; align-items:center; gap:12px; }
strong { color:var(--text); font-size:15px; font-weight:600; }
.summary strong { display:block; font-size:16px; }
.summary div span { font-size:12px; color:var(--muted); }
.description { margin:12px 0 0; }
dl { margin:18px 0 0; border-top:1px solid var(--line); padding-top:16px; display:grid; grid-template-columns:76px minmax(0,1fr); gap:12px; }
dt { color:var(--muted); }
dd { margin:0; color:var(--text); }
.export-tree, .page-segments { margin-top:14px; }
.kept { padding:12px; border-radius:8px; background:var(--surface-muted); }
.form-error { margin-top:8px; }
</style>
