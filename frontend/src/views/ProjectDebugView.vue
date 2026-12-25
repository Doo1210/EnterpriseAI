<script setup lang="ts">
import { useRoute } from 'vue-router'
import { CodeXml, RefreshCw } from 'lucide-vue-next'
import { usePlatformStore } from '@/stores/platform'
import { useDevelopmentStore } from '@/stores/development'
import { projectLink } from '@/pluginProjects'
import BomPreviewView from './BomPreviewView.vue'
import StudioSample from '@/components/StudioSample.vue'
import PageHeader from '@/components/PageHeader.vue'

const route = useRoute()
const id = route.name === 'bom-preview' ? 'bom-compare' : route.params.projectId
const project = useDevelopmentStore().forMember(usePlatformStore().currentUser.id).projects.find(item => item.id === id)!
const debug = project.debug
const versionLabel = (project.debugRelease ? '版本调试 ' : '开发版 ') + debug.version
</script>

<template>
  <BomPreviewView v-if="project.debuggingBom" :runtime="debug" :project-id="project.id" :version="versionLabel" />
  <section v-else class="page page-surface page-with-control-inset preview">
    <PageHeader :title="debug.plugin">
      <template #after-title><span class="preview-label">{{ versionLabel }}</span></template>
      <template #actions>
        <el-button v-if="debug.debugging" @click="project.runs.push('已重新加载 ' + debug.plugin + ' ' + debug.version)"><RefreshCw :size="14" />重新加载</el-button>
        <el-button @click="debug.debugging = !debug.debugging">{{ debug.debugging ? '停止调试' : '开始调试' }}</el-button>
        <RouterLink :to="projectLink(project.id)"><CodeXml :size="15" />返回开发区</RouterLink>
      </template>
    </PageHeader>
    <StudioSample :project="project" :display="project.debugDisplay" />
    <section v-if="debug.debugging" class="logs">
      <strong>控制台 · {{ debug.plugin }}</strong>
      <p v-for="(row, i) in project.runs.slice().reverse()" :key="i">{{ row }}</p>
    </section>
  </section>
</template>

<style scoped>
.preview { height:100%; display:flex; flex-direction:column; }
.logs { height:24%; overflow:auto; padding:16px 24px; border-top:1px solid var(--line); font-size:13px; }
.logs p { color:var(--muted); overflow-wrap:anywhere; }
a { display:flex; align-items:center; gap:6px; font-size:13px; color:var(--muted); }
</style>
