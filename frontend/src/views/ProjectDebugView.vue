<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { CodeXml, RefreshCw, Square } from 'lucide-vue-next'
import { ElMessage } from 'element-plus'
import { useDevelopmentStore } from '@/stores/development'
import { usePlatformStore } from '@/stores/platform'
import { projectLink } from '@/pluginProjects'
import { folderLink, isTestChat, record, stopRuntime } from '@/studioRuntime'
import BomPreviewView from './BomPreviewView.vue'
import StudioSample from '@/components/StudioSample.vue'
import StudioTestChat from '@/components/StudioTestChat.vue'
import PluginDebugPanel from '@/components/PluginDebugPanel.vue'
import PageHeader from '@/components/PageHeader.vue'

const route = useRoute()
const router = useRouter()
const id = route.name === 'bom-preview' ? 'bom-compare' : route.params.projectId
const project = useDevelopmentStore().forMember(usePlatformStore().currentUser.id).projects.find(item => item.id === id)!
const debug = project.debug
const versionLabel = (project.debugRelease ? '版本调试 ' : '开发版 ') + debug.version
const type = project.debugType
const chat = computed(() => isTestChat(project,route.query.view))
const parent = computed(() => chat.value ? undefined : {
  label: type === 'tool' ? '工具' : type === 'connector' ? '连接器' : '扩展', to:folderLink(type),
})
function stop() {
  stopRuntime(project)
  ElMessage.success('已停止调试并移除临时入口')
  void router.replace(projectLink(project.id))
}
function reload() {
  project.debugger.paused = false
  record(project,'控制台','已重新加载 ' + debug.plugin + ' ' + debug.version)
  ElMessage.success('已重新加载当前调试版本，保留测试数据')
}
</script>

<template>
  <BomPreviewView v-if="project.debuggingBom && project.runtime.enabled" :runtime="debug" :project-id="project.id" :version="versionLabel" @stop="stop" />
  <section v-else class="page page-surface page-with-control-inset runtime">
    <PageHeader :title="project.debugDisplay.title" :parent="parent">
      <template #after-title><span class="preview-label">{{ versionLabel }}</span></template>
      <template #actions>
        <span class="running">{{ project.debugger.paused ? '已暂停' : '模拟调试中' }}</span>
        <button class="action" @click="reload"><RefreshCw :size="14" />重新加载</button>
        <button class="action" @click="stop"><Square class="stop" :size="12" fill="currentColor" />停止调试</button>
        <RouterLink :to="projectLink(project.id)" class="action back"><CodeXml :size="15" />返回开发区</RouterLink>
      </template>
    </PageHeader>
    <div v-if="debug.panel !== 'full'" class="page-body simulation">
      <el-empty v-if="!project.runtime.enabled" description="调试入口已关闭"><el-button @click="project.runtime.enabled = true">重新开启</el-button></el-empty>
      <el-empty v-else-if="project.debugger.paused" description="已在断点暂停"><el-button @click="project.debugger.paused = false">继续运行</el-button></el-empty>
      <template v-else>
        <p v-if="project.sampleType !== type" class="example">使用对应类型的交互示例，未执行项目源码。</p>
        <StudioTestChat v-if="chat" :project="project" />
        <StudioSample v-else :project="project" />
      </template>
    </div>
    <PluginDebugPanel :session="debug" />
  </section>
</template>

<style scoped>
.runtime { height:100%; min-height:510px; display:flex; flex-direction:column; }
.runtime :deep(.page-toolbar-controls) { gap:8px; }
.runtime :deep(.page-controls) { flex:none; }
.simulation { flex:1; min-height:0; display:flex; flex-direction:column; overflow:auto; }
.example { margin:0; font-size:12px; padding:6px var(--page-control-inline); background:var(--surface-muted); color:var(--muted); }
.action,.running { display:inline-flex; align-items:center; justify-content:center; gap:6px; white-space:nowrap; }
.action { font-size:13px; padding:0 11px; height:32px; border-radius:var(--radius-surface); background:var(--surface); border:1px solid var(--line); color:var(--text-secondary); font-weight:550; }
.action:hover { background:var(--surface-hover); }
.stop { color:var(--palette-red); }
.running { color:#137854; margin-right:6px; font-size:13px; }
.running::before { content:''; width:7px; height:7px; border-radius:50%; background:#19a66f; }
@container (max-width:680px) { .running { display:none } .action { font-size:12px; padding:0 7px; } }
</style>
