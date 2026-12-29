<script setup>
import { computed, onUnmounted, ref, defineAsyncComponent } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useProjectResources } from './projectResources'
import ProjectHome from './ProjectHome.vue'
import { createWorkspace, projectLibrary, projectRow } from './workspace.mjs'
import { documentFor, downloadProject, parseProject } from './projectFile.mjs'
import { buildScenario } from './scenarioBuilder.mjs'

// 依赖门户资源与权限的配置页只由主原型加载，离线示例保持独立。
const { resolve:projectResources, catalog } = useProjectResources()
const AssistantEditor = defineAsyncComponent(() => import('./AssistantEditor.vue'))
const ProjectLayout = defineAsyncComponent(() => import('./ProjectLayout.vue'))
const props = defineProps({ memberId: String, projectId: String })
const router = useRouter()
const library = projectLibrary(props.memberId)
const { projects, home } = library
const importError = ref('')
const session = projects.get(props.projectId)
const rows = computed(() => [...projects.values()].map(projectRow))

const locationFor = (projectId = '') => ({ name:'development-two', params:{ projectId } })
if (session) session.project.lastOpened = Date.now()
else if (props.projectId) {
  ElMessage.warning('项目已删除或不在当前账号的项目空间中。')
  router.replace(locationFor())
}
function open(id) { router.push(locationFor(id)) }
async function jump(id, action, objectId) {
  const target = projects.get(id)
  if (!target) return
  if (action === 'chat' && !objectId) objectId = rows.value.find(row => row.id === id)?.assistantId
  // 仅本次站内跳转使用，浏览器回退、普通重开和项目导出都不重放快捷操作。
  const intent = { action, objectId }
  target.homeIntent = intent
  const failure = await router.push(locationFor(id))
  if (failure && target.homeIntent === intent) delete target.homeIntent
}
function create(info) {
  // 导入会同时提供对象与引用。模板、空白项目才由 createWorkspace 填充默认对象。
  const source = info.copyId ? documentFor(projects.get(info.copyId)) : info
  const id = 'project-' + library.nextId++
  projects.set(id, createWorkspace({ ...source, id, name:info.name, description:info.description }))
  home.query = ''
  open(id)
}
function createScenario() {
  const request = home.request.trim()
  if (!request) return
  const { name:base, description, items, sample, notes, summary, reused } = buildScenario(request, catalog.value)
  let name = base
  const names = new Set(rows.value.map(row => row.name.toLowerCase()))
  for (let n = 2; names.has(name.toLowerCase()); n++) {
    const suffix = ' (' + n + ')'
    name = base.slice(0, 24 - suffix.length) + suffix
  }
  create({ name, description, items, template:'blank', layout:'agent',
    plan:{ request, summary, sample, notes, reused, assistantId:items.find(o => o.kind==='assistant').id } })
  home.request = ''
}
function update({ id, name, description }) {
  Object.assign(projects.get(id).project, { name, description })
}
function remove(id) {
  projects.delete(id)
  ElMessage.success('项目已删除')
}

let pending = 0
onUnmounted(() => {
  pending++
  if (session) delete session.homeIntent
})
async function importProject(file) {
  importError.value = ''
  const token = ++pending
  try {
    const data = parseProject(await file.text())
    if (token !== pending) return
    const name = data.name
    for (let n = 1; rows.value.some(row => row.name.toLowerCase() === data.name.toLowerCase()); n++) {
      const suffix = ' 导入' + (n === 1 ? '' : ' ' + n)
      data.name = name.slice(0,24 - suffix.length) + suffix
    }
    create(data)
    ElMessage.success('已导入独立项目「' + data.name + '」')
  } catch (error) {
    if (token === pending) importError.value = error.message
  }
}
</script>

<template>
  <ProjectLayout v-if="session" :workspace="session" :project-resources="projectResources" :catalog="catalog" :assistant-editor="AssistantEditor" @home="open()" />
  <ProjectHome v-else :projects="rows" :home="home" :import-error="importError"
    @open="open" @jump="jump" @create="create" @generate="createScenario" @update="update" @remove="remove"
    @export="id => downloadProject(projects.get(id))" @import="importProject" />
</template>
