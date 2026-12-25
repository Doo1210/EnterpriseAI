<script setup lang="ts">
import { computed, ref } from 'vue'
import { Bot } from 'lucide-vue-next'
import { usePlatformStore, type Assistant } from '@/stores/platform'
import FilterTabs from './FilterTabs.vue'

const props = defineProps<{ preset?: ReturnType<typeof assistantOption> }>()
const selectedAssistant = defineModel<string>({ required: true })
const platform = usePlatformStore()
const assistantScopes = [{ value: 'mine', label: '我的' }, { value: 'shared', label: '共享' }] as const
const assistantScope = ref<(typeof assistantScopes)[number]['value']>('mine')
const assistantOptions = computed(() => assistantScope.value === 'mine'
  ? [...(props.preset ? [props.preset] : []), ...platform.myAssistants.map(assistantOption)]
  : [
    ...platform.sharedAssistants.filter(assistant => assistant.scope === 'organization'),
    ...platform.sharedAssistants.filter(assistant => assistant.scope !== 'organization'),
  ].map(assistantOption))

const selectedLabel = computed(() => {
  if (props.preset && selectedAssistant.value === props.preset.id) return props.preset.label
  const active = platform.visibleAssistants.find(item => item.id === platform.resolveAssistantId(selectedAssistant.value))
  return active ? assistantOption(active).label : '原助理已不可用，请重新选择'
})

function assistantOption({ id, name, scope, userId }: Assistant) {
  let grant = ''
  if (scope === 'organization') grant = '企业组织授权'
  else if (userId !== platform.currentUser.id) {
    const owner = platform.users.find(user => user.id === userId)
    grant = `${owner?.name ?? '成员'} 授权`
  }
  return { id, name, grant, label: grant ? `${name} · ${grant}` : name }
}

function onAssistantPickerVisibility(open: boolean) {
  if (open) assistantScope.value = platform.sharedAssistants.some(assistant => assistant.id === selectedAssistant.value) ? 'shared' : 'mine'
}
</script>

<template>
  <el-select v-model="selectedAssistant" aria-label="选择助理" placeholder="选择助理" class="assistant-select"
    popper-class="conversation-binding-options" @visible-change="onAssistantPickerVisibility"
    :popper-options="{ modifiers: [{ name: 'preventOverflow', options: { padding: 8, tether: false } }] }"
    :no-data-text="assistantScope === 'mine' ? '暂无自有助理' : '暂无共享助理'">
    <template #prefix><Bot :size="15" aria-hidden="true" /></template>
    <template #header>
      <FilterTabs v-model="assistantScope" class="assistant-picker-tabs" label="助理范围" :options="assistantScopes" />
    </template>
    <template #label><span>{{ selectedLabel }}</span></template>
    <el-option v-for="option in assistantOptions" :key="option.id" :value="option.id" :label="option.label">
      <span class="assistant-option" :title="option.label">
        <span>{{ option.name }}</span>
        <small v-if="option.grant">· {{ option.grant }}</small>
      </span>
    </el-option>
  </el-select>
</template>

<style scoped>
.assistant-select { flex: 0 1 140px; min-width: 0; }
:global(.conversation-binding-options) { width: min(312px, calc(100vw - 24px)); }
:global(.conversation-binding-options .el-select-dropdown__header) { padding: 8px; }
.assistant-picker-tabs { width: 100%; }
.assistant-picker-tabs :deep(.page-segment) { flex: 1; }
.assistant-option { display: flex; align-items: baseline; gap: 4px; }
.assistant-option > * { overflow: hidden; text-overflow: ellipsis; }
.assistant-option small {
  flex: none; max-width: 48%; font-size: 12px; font-weight: 400;
  color: color-mix(in srgb, var(--muted) 88%, var(--surface));
}
</style>
