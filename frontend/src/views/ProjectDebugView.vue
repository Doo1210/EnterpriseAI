<script setup lang="ts">
import { pluginMenuNames } from '@/extensionCatalog'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useDevelopmentStore, type Project } from '@/stores/development'
import { usePlatformStore } from '@/stores/platform'
import { projectLink } from '@/pluginProjects'
import { folderLink, isTestChat, record, stopRuntime } from '@/studioRuntime'
import { startDebug } from '@/stores/bomPreview'
import BomPreviewView from './BomPreviewView.vue'
import StudioSample from '@/components/StudioSample.vue'
import StudioTestChat from '@/components/StudioTestChat.vue'
import PluginDebugPanel from '@/components/PluginDebugPanel.vue'
import PluginDebugBadge from '@/components/PluginDebugBadge.vue'
import PluginDebugToolbar from '@/components/PluginDebugToolbar.vue'
import PageHeader from '@/components/PageHeader.vue'

const props = defineProps<{ sessionProject?: Project }>()
const route = useRoute()
const router = useRouter()
const id = route.name === 'bom-preview' ? 'bom-compare' : route.params.projectId
const project = props.sessionProject ?? useDevelopmentStore().forMember(usePlatformStore().currentUser.id).projects.find(item => item.id === id)!
const debug = project.debug
const type = project.debugType
const showBom = computed(() => project.debuggingBom && project.runtime.enabled)
const chat = computed(() => isTestChat(project,route.query.view))
const parent = computed(() => props.sessionProject || chat.value ? undefined : {
  label: type === 'tool' ? pluginMenuNames.工具 : type === 'connector' ? pluginMenuNames.连接器 : pluginMenuNames.扩展,
  to: folderLink(type),
})
function stop() {
  stopRuntime(project)
  ElMessage.success('已停止调试并移除临时入口')
  void router.replace(projectLink(project.id))
}
function reload() {
  project.debugger.paused = false
  if (showBom.value) {
    startDebug(debug, true)
    ElMessage.success('已重新加载，当前对比结果已保留')
    return
  }
  record(project,'控制台','已重新加载 ' + debug.plugin + ' ' + debug.version)
  ElMessage.success('已重新加载当前调试版本，保留测试数据')
}
</script>

<template>
  <PluginDebugToolbar v-if="debug.debugging && !sessionProject" v-model="project.runtime.toolbarPosition"
    :project-id="project.id" @reload="reload" @stop="stop" />
  <BomPreviewView v-if="showBom" :runtime="debug" />
  <section v-else class="page page-surface page-with-control-inset runtime" :class="{ 'session-runtime': sessionProject }">
    <PageHeader v-if="!sessionProject" :title="project.debugDisplay.title" :parent="parent">
      <template #after-title>
        <PluginDebugBadge v-if="debug.debugging" :version="debug.version" />
        <span v-if="project.debugger.paused" class="paused">已暂停</span>
      </template>
    </PageHeader>
    <div v-show="debug.panel !== 'full'" class="page-body simulation">
      <el-empty v-if="!sessionProject && !project.runtime.enabled" description="调试入口已关闭"><el-button @click="project.runtime.enabled = true">重新开启</el-button></el-empty>
      <el-empty v-else-if="project.debugger.paused" description="已在断点暂停"><el-button @click="project.debugger.paused = false">继续运行</el-button></el-empty>
      <template v-else>
        <p v-if="project.sampleType !== type" class="example">使用对应类型的交互示例，未执行项目源码。</p>
        <slot v-if="sessionProject" />
        <StudioTestChat v-else-if="chat" :project="project" />
        <StudioSample v-else :project="project" />
      </template>
    </div>
    <PluginDebugPanel :session="debug">
      <PluginDebugToolbar v-if="sessionProject && debug.debugging" v-model="project.runtime.toolbarPosition"
        docked :project-id="project.id" @reload="reload" @stop="stop" />
    </PluginDebugPanel>
  </section>
</template>

<style scoped>
.runtime { height:100%; min-height:510px; display:flex; flex-direction:column; }
.session-runtime { position:relative; }
.session-runtime .simulation { padding:0; }
.runtime :deep(.page-controls) { flex:none; }
.simulation { flex:1; min-height:0; display:flex; flex-direction:column; overflow:auto; }
.example { margin:0; font-size:12px; padding:6px var(--page-control-inline); background:var(--surface-muted); color:var(--muted); }
.paused { font-size:13px; color:var(--muted); }
</style>
