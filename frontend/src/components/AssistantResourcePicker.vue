<script setup lang="ts">
import { computed, ref } from 'vue'
import { Search } from '@element-plus/icons-vue'
import type { LucideIcon } from 'lucide-vue-next'
import FilterTabs from '@/components/FilterTabs.vue'

export interface AssistantOption {
  id: string
  name: string
  description?: string
  source: string
  owned: boolean
  reason: string
  bound: boolean
}

const props = defineProps<{
  noun: string
  icon: LucideIcon
  options: AssistantOption[]
  projectOptions?: AssistantOption[]
  libraryHint?: string
  organization: boolean
}>()
const emit = defineEmits<{ close: []; apply: [ids: string[], projectIds: string[]] }>()
const title = computed(() => '添加' + props.noun)
const scopes = [
  { value: 'all', label: '全部' }, { value: 'own', label: '我的' }, { value: 'shared', label: '共享' },
] as const
const libraryScopes = [{ value: 'all', label: '全部归属' }, scopes[1], scopes[2]] as const
const projectScopes = [
  { value: 'all', label: '全部' }, { value: 'project', label: '本项目' }, { value: 'library', label: '资源库' },
] as const
const scope = ref<(typeof scopes)[number]['value']>('all')
const origin = ref<(typeof projectScopes)[number]['value']>('all')
const search = ref('')
const selection = ref<string[]>([])
// 来源是选项身份的一部分，导入的项目对象可能与个人目录中的资源同名或同 ID。
const rows = computed(() => [
  ...(props.projectOptions ?? []).map(item => ({ ...item, key: 'project:' + item.id, project: true })),
  ...props.options.map(item => ({ ...item, key: 'library:' + item.id, project: false })),
])
const filtered = computed(() => {
  const query = search.value.trim().toLocaleLowerCase()
  return rows.value.filter(item => {
    if (origin.value === 'project' && !item.project || origin.value === 'library' && item.project) return false
    if ((!props.projectOptions || origin.value === 'library') && scope.value !== 'all' && (scope.value === 'own') !== item.owned) return false
    return [item.name, item.description, item.source].some(value => value?.toLocaleLowerCase().includes(query))
  }).sort((a, b) => Number(a.bound) - Number(b.bound))
})
const selected = computed(() => {
  const available = new Set(rows.value.filter(item => !item.bound && !item.reason).map(item => item.key))
  return selection.value.filter(id => available.has(id))
})
function apply() {
  const byKey = new Map(rows.value.map(item => [item.key, item]))
  const chosen = selected.value.map(key => byKey.get(key)!)
  emit('apply', chosen.filter(item => !item.project).map(item => item.id), chosen.filter(item => item.project).map(item => item.id))
}
function choose(id: string, checked: boolean) {
  if (!checked) selection.value = selection.value.filter(current => current !== id)
  else if (!selection.value.includes(id)) selection.value.push(id)
}
</script>

<template>
  <el-dialog :model-value="true" :title="title" width="min(580px, calc(100vw - 26px))"
    append-to-body align-center @update:model-value="(open: boolean) => { if (!open) emit('close') }">
    <div class="assistant-asset-picker">
      <div class="asset-picker-toolbar">
        <FilterTabs v-if="projectOptions" v-model="origin" :label="noun + '来源'" :options="projectScopes" />
        <FilterTabs v-else-if="!organization" v-model="scope" :label="noun + '资源范围'" :options="scopes" />
        <el-input v-model="search" :prefix-icon="Search" aria-label="搜索资源" :placeholder="'搜索' + noun" clearable />
      </div>
      <p v-if="libraryHint && origin !== 'project'" class="library-hint">{{ libraryHint }}</p>
      <FilterTabs v-else-if="projectOptions && origin === 'library'" v-model="scope" :label="noun + '资源范围'" :options="libraryScopes" />
      <div class="asset-picker-options" role="group" :aria-label="title">
        <label v-for="option in filtered" :key="option.key" class="asset-picker-option"
          :class="{ selected: selected.includes(option.key) }">
          <input type="checkbox" name="assistant-picker-option" :aria-label="option.name"
            :checked="option.bound || selected.includes(option.key)" :disabled="option.bound || !!option.reason"
            @change="choose(option.key, ($event.target as HTMLInputElement).checked)">
          <span class="asset-picker-icon"><component :is="icon" :size="16" aria-hidden="true" /></span>
          <span class="asset-picker-info">
            <span><strong>{{ option.name }}</strong><span v-if="option.bound"> · 已添加</span></span>
            <span v-if="option.description">{{ option.description }}</span>
            <span v-if="option.reason" class="binding-warning">{{ option.reason }}</span>
          </span>
          <span v-if="projectOptions" class="asset-picker-source" :class="{ local: option.project }">
            {{ option.project ? '本项目' : '资源库' }}<template v-if="!option.project && option.source"> · {{ option.source }}</template>
          </span>
          <span v-else-if="!organization && !option.owned && option.source" class="asset-picker-source">{{ option.source }}</span>
        </label>
        <p v-if="!filtered.length && !(libraryHint && origin === 'library')" class="binding-empty">{{ search.trim() ? '没有符合搜索条件的' + noun + '。' : '当前范围暂无' + noun + '。' }}</p>
      </div>
    </div>
    <template #footer>
      <div class="picker-footer">
        <span aria-live="polite">已选 {{ selected.length }} 项</span>
        <div>
          <el-button @click="emit('close')">取消</el-button>
          <el-button type="primary" :disabled="!selected.length" @click="apply">添加</el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.assistant-asset-picker { display: grid; gap: 12px; min-width: 0; container-type: inline-size; }
.asset-picker-toolbar, .picker-footer { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; }
.asset-picker-toolbar :deep(.page-segments) { max-width: 100%; }
.asset-picker-toolbar :deep(.el-input) { flex: 1 1 180px; min-width: 0; }
.asset-picker-toolbar :deep(.el-input__inner:focus-visible) { outline: none; }
.asset-picker-options { display: grid; align-content: start; gap: 6px; min-height: min(26dvh, 200px); max-height: min(48dvh, 380px); overflow: auto; }
.asset-picker-option { display: flex; align-items: center; gap: 10px; padding: 9px 10px; border: 1px solid var(--line); border-radius: var(--radius-surface); cursor: pointer; }
.asset-picker-option:hover { border-color: var(--line-strong); }
.asset-picker-option.selected { background: var(--surface); border-color: var(--accent); }
.asset-picker-option input { flex: none; margin: 0; }
.asset-picker-icon { display: grid; place-items: center; flex: 0 0 30px; height: 30px; border-radius: 8px; background: var(--surface-muted); color: var(--muted); }
.asset-picker-info { display: grid; gap: 3px; flex: 1; min-width: 0; }
.asset-picker-info, .asset-picker-source, .binding-empty, .picker-footer { color: var(--muted); font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
.asset-picker-info strong { font-size: 13px; color: var(--text); }
.library-hint { margin:0; color:var(--muted); font-size:12px; line-height:1.6; }
.asset-picker-source.local { color:var(--accent); }
.asset-picker-source { max-width: 32%; text-align: end; }
.asset-picker-option:has(input:disabled) { cursor: default; }
.asset-picker-option:has(input:disabled) strong { color: var(--muted); }
.binding-warning { color: var(--el-color-warning-dark-2); }
.binding-empty { margin: 16px 0; text-align: center; }
.picker-footer > div { margin-inline-start: auto; }
@container (max-width: 360px) {
  .asset-picker-icon { display: none; }
  .asset-picker-option { flex-wrap: wrap; gap: 4px 8px; }
  .asset-picker-source { flex-basis: 100%; max-width: 100%; margin-inline-start: 22px; text-align: start; }
}
</style>
