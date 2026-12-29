<script>
// 项目切换对象后可返回原分类。视图位置不属于助理配置，也不随项目导出。
const sections = new WeakMap()
</script>

<script setup>
import { computed, reactive, ref, toRef, watch } from 'vue'
import { ArrowUpRight, MessageSquareText } from 'lucide-vue-next'
import AssistantConfigurationView from '@/views/AssistantConfigurationView.vue'

const props = defineProps({
  item: { type: Object, required: true },
  pool: { type: Array, required: true },
  process: Boolean,
  graph: Object,
  focusSection: String,
})
const emit = defineEmits(['open', 'create', 'ask'])
const name = ref(props.item.name)
let previousName = props.item.name
const nameError = computed(() => {
  const proposed = name.value.trim().toLowerCase()
  if (!proposed) return '请输入助理名称'
  if (props.pool.some(o => o.id !== props.item.id && o.name.toLowerCase() === proposed)) return '项目中已有同名对象'
  return ''
})
function changeName(next) {
  name.value = next
  if (!nameError.value) props.item.name = next.trim()
}
function finishName() {
  if (nameError.value) props.item.name = previousName
  previousName = props.item.name
  name.value = props.item.name
}

// 项目对象和资源库原件分别按各自的标识保存，即使同名也可独立添加和移除。
function choices(kind) {
  const enabled = new Set(props.item[kind + 'Ids'])
  return props.pool.filter(o => o.kind === kind).map(o => ({
    id:o.id, name:o.name, source:'本项目', owned:false, reason:'', bound:enabled.has(o.id),
    description: o.description || (kind === 'flow'
      ? props.process ? '偏差超过 ' + (o.limit ?? '未设定') + ' mm 时转人工复核' : [o.yes, o.no].filter(Boolean).join(' / ')
      : o.text?.slice(0, 140)),
  }))
}
function changeReferences(kind, ids, active) {
  const field = kind + 'Ids'
  const next = new Set(props.item[field])
  for (const id of ids) {
    if (active) next.add(id)
    else next.delete(id)
  }
  props.item[field] = [...next]
}

// 映射项目字段，沿用本人可访问的资源目录，不创建或保存门户助理。
const project = reactive({
  id: props.item.id,
  section: sections.get(props.item) || 'instructions',
  nameError,
  objects: computed(() => ({ skill: choices('skill'), flow: choices('flow'), tool: choices('tool') })),
  draft: {
    name: computed({ get: () => name.value, set: changeName }),
    instructions: toRef(props.item, 'text'),
    description: toRef(props.item, 'description', ''),
    icon: toRef(props.item, 'icon', 'bot'),
    resourceIds: toRef(props.item, 'resourceIds', []),
    disabledCapabilityIds: toRef(props.item, 'disabledCapabilityIds', []),
    disabledBuiltinToolIds: toRef(props.item, 'disabledBuiltinToolIds', []),
    disabledExtensionToolIds: toRef(props.item, 'disabledExtensionToolIds', []),
    allowedUserIds: [],
  },
})
function switchSection(id) {
  sections.set(props.item, id)
  project.section = id
}
watch(() => props.focusSection, id => {
  if (id) switchSection(id)
}, { immediate: true })

const entryPoints = computed(() => props.process
  ? (props.graph.assistant?.id === props.item.id ? [props.graph.plugin] : [])
  : props.pool.filter(o => o.kind === 'plugin' && o.assistantId === props.item.id))
</script>

<template>
  <div class="object-editor project-assistant">
    <AssistantConfigurationView :project="project" @section-change="switchSection" @name-blur="finishName"
      @change-project="changeReferences" @create-project="kind => emit('create', kind, kind + 'Ids')"
      @open-project="id => emit('open', id)">
      <template #promptActions>
        <div class="prompt-actions">
          <button type="button" @click="emit('ask', '请检查「' + item.name + '」的职责和能力配置。')">
            <MessageSquareText :size="15" />检查配置
          </button>
          <button v-for="entry in entryPoints" :key="entry.id" type="button" @click="emit('open', entry.id)">
            {{entry.type === '工作台' ? '绑定工作台' : '预览入口'}} · {{entry.name}}<ArrowUpRight :size="14" />
          </button>
        </div>
      </template>
    </AssistantConfigurationView>
  </div>
</template>

<style scoped>
.project-assistant { display: flex; flex: 1; min-height: 0; min-width: 0; container: assistant-editor / inline-size; }
.project-assistant .configuration-project {
  --page-control-inline: 16px;
  --page-body-start: 16px;
  min-height: 0;
  overflow: hidden;
}
.project-assistant :deep(.configuration-layout) { grid-template-rows: minmax(0, 1fr); min-height: 0; gap: 16px; }
.project-assistant :deep(.configuration-navigation) { overflow: auto; min-height: 0; }
.project-assistant :deep(.configuration-content) {
  min-height: 0; align-self: stretch; overflow: auto; overscroll-behavior: contain; padding: 2px 4px 6px;
}
.project-assistant :deep(.instructions-layout .el-textarea__inner) { min-height: 184px; max-height: 55dvh; }
.prompt-actions { display:flex; align-items:center; flex-wrap:wrap; gap:10px; padding-top:10px; border-top:1px solid var(--line); }
.prompt-actions button {
  display:inline-flex; align-items:center; gap:4px; padding:4px 0; border:0; background:transparent;
  color:var(--accent); font-weight:500; font-size:12.5px; overflow-wrap:anywhere;
}
.prompt-actions button:hover { text-decoration:underline; }
@container assistant-editor (min-width: 641px) {
  .project-assistant :deep(.configuration-layout) { grid-template-columns: 132px minmax(0, 1fr); }
}
@container assistant-editor (max-width: 640px) {
  .project-assistant .configuration-project { --page-control-inline: 10px; --page-body-start: 2px; }
  .project-assistant :deep(.configuration-layout) { grid-template-rows: auto minmax(0, 1fr); gap: 12px; }
}
</style>
