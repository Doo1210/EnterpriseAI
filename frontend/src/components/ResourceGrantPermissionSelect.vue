<script setup lang="ts" generic="P extends PermissionLevel">
import { ChevronDown } from 'lucide-vue-next'
import { permissionLabels, type PermissionLevel } from '@/grantMembers'

const props = defineProps<{
  modelValue?: P
  levels: readonly P[]
  label: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: P] }>()
function change(event: Event) {
  const input = event.target as HTMLSelectElement
  const value = props.levels.find(level => level === input.value)
  if (!props.modelValue) input.value = ''
  if (value) emit('update:modelValue', value)
}
</script>

<template>
  <label class="grant-level" :class="{ highlighted: modelValue && modelValue !== levels[0], batch: !modelValue }">
    <select :value="modelValue ?? ''" :aria-label="label" @change="change">
      <option v-if="!modelValue" disabled value="">{{ label }}</option>
      <option v-else-if="!levels.includes(modelValue)" disabled :value="modelValue">{{ permissionLabels[modelValue] }}（已有）</option>
      <option v-for="level in levels" :key="level" :value="level">{{ permissionLabels[level] }}</option>
    </select>
    <ChevronDown :size="14" aria-hidden="true" />
  </label>
</template>

<style scoped>
.grant-level { position: relative; display: inline-flex; max-width: 100%; width: 104px; color: var(--text); }
.grant-level select { width: 100%; height: 28px; padding: 0 18px 0 9px; appearance: none; border: 1px solid transparent;
  font: inherit; font-size: 13px; color: inherit; cursor: pointer; border-radius: 5px; background: #f5f7fb; }
.grant-level svg { position: absolute; top: 7px; right: 5px; pointer-events: none; }
.grant-level.highlighted, .grant-level.batch { color: var(--accent); }
.highlighted select { background: var(--soft); }
.batch { width: auto; }
.batch select { background: white; border-color: var(--line); padding-left: 6px; font-size: 12px; }
.grant-level select:hover { border-color: var(--line-strong); }
.grant-level select:focus-visible { border-color: var(--accent); }
</style>
