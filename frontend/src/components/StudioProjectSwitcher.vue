<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Check, ChevronDown, Download, FileUp, Folder, FolderOpen, House, Plus } from 'lucide-vue-next'
import { type Project } from '@/stores/development'
import { projectLink } from '@/pluginProjects'
import DetailBreadcrumbs from './DetailBreadcrumbs.vue'
import ProjectLauncher from './ProjectLauncher.vue'
import ProjectRecordDialog from './ProjectRecordDialog.vue'

const { project, projects, compact } = defineProps<{ project: Project; projects: Project[]; compact: boolean }>()
const router = useRouter()
const launcher = ref<InstanceType<typeof ProjectLauncher>>()
const record = ref<InstanceType<typeof ProjectRecordDialog>>()
const recent = computed(() => projects.slice().sort((a, b) => b.lastOpened - a.lastOpened))
</script>

<template>
  <DetailBreadcrumbs class="project-path" :parent="{ label: '项目首页', to: { name: 'development' } }" :title="project.name">
    <template #parent-label>
      <House :size="16" aria-hidden="true" /><span class="home-label">项目首页</span>
    </template>
    <template #current>
      <el-dropdown trigger="click" placement="bottom-start" :show-arrow="false" :offset="7"
        popper-class="studio-project-menu" max-height="min(460px, 68dvh)">
        <button class="switch-project" aria-label="切换项目" :aria-description="project.name" :title="project.name + ' · 切换项目'">
          <FolderOpen v-if="compact" :size="16" /><span v-else>{{ project.name }}</span><ChevronDown :size="14" />
        </button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item :icon="Plus" @click="launcher?.open('create')">新建项目</el-dropdown-item>
            <el-dropdown-item :icon="FileUp" @click="launcher?.open('import')">导入项目</el-dropdown-item>
            <el-dropdown-item :icon="Download" @click="record?.open(project, 'export')">导出项目</el-dropdown-item>
            <el-dropdown-item v-for="(item, index) in recent" :key="item.id" :divided="index === 0" class="project-choice"
              :aria-label="item.name" :aria-current="item.id === project.id ? 'page' : undefined"
              @click="router.push(projectLink(item.id))">
              <component :is="item.id === project.id ? FolderOpen : Folder" :size="16" />
              <span class="project-info"><strong>{{ item.name }}</strong><small>{{ item.description || item.repository?.url || '暂无项目描述' }}</small></span>
              <Check v-if="item.id === project.id" :size="15" />
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </template>
  </DetailBreadcrumbs>
  <ProjectLauncher ref="launcher" />
  <ProjectRecordDialog ref="record" />
</template>

<style scoped>
.project-path { min-width:0; max-width:460px; }
.project-path :deep(.directory-path) { gap:2px; padding:0; overflow:hidden; }
.project-path :deep(.directory-path a) {
  display:grid; place-items:center; color:var(--muted); width:30px; height:30px; border-radius:7px;
}
.project-path :deep(.directory-path a:hover) { color:var(--text); }
.project-path :deep(.directory-path-separator) { color:var(--hint); }
.project-path :deep(li:last-child) { flex-shrink:1; }
.project-path :deep(.el-dropdown) { min-width:0; }
.home-label { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
.switch-project {
  display:flex; align-items:center; min-width:0; height:30px; padding:0 7px; gap:7px; border:0; border-radius:7px;
  font-size:14px; font-weight:600; color:var(--text); background:transparent;
}
.switch-project:is(:hover,[aria-expanded=true]) { background:var(--surface-hover); }
.switch-project:focus-visible { outline-offset:-2px; }
.switch-project svg { flex:none; color:var(--muted); }
.switch-project[aria-expanded=true] svg:last-child { transform:rotate(180deg); }
.switch-project span,.project-info > * { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
:global(.studio-project-menu .el-dropdown-menu) { width:min(318px, calc(100vw - 24px)); }
:global(.studio-project-menu .project-choice) { gap:10px; color:var(--muted); }
:global(.studio-project-menu .project-choice[aria-current=page]) { color:var(--accent); background:var(--soft); }
.project-info { display:flex; flex-direction:column; min-width:0; flex:1; gap:2px; line-height:18px; }
.project-info strong { font-weight:550; color:var(--text); }
.project-choice[aria-current=page] strong { color:inherit; }
.project-info small { font-size:12px; color:var(--muted); }
@media(max-width:540px) {
  .project-path :deep(.directory-path) { gap:0; }
  .switch-project { gap:3px; padding:0 4px; font-size:13px; }
}
</style>
