<script lang="ts">
let activeSelect: { blur: () => void } | undefined
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, useTemplateRef } from 'vue'
import { ElSelect } from 'element-plus'
import { managedGrantLevels, managedPermissionLabels, managedPermissionLevel, type ManagedResourcePermission } from '@/resourceGovernance'

const props = defineProps<{
  modelValue: ManagedResourcePermission[]; label: string; mixed?: boolean;
  allowIndividual?: boolean; useOnly?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: ManagedResourcePermission[]]; individual: [] }>()
const control = useTemplateRef<InstanceType<typeof ElSelect>>('control')
const levels = computed(() => managedGrantLevels(props.useOnly ? 'assistant' : 'skill'))
const currentLevel = computed(() => managedPermissionLevel(props.modelValue))
const currentOption = computed(() => !props.mixed ? levels.value.find(level => level === currentLevel.value) : undefined)
const placeholder = computed(() => props.mixed ? '各自授权'
  : currentLevel.value && !currentOption.value ? `${managedPermissionLabels[currentLevel.value]}（已有）` : '选择权限')

function updateVisibility(visible: boolean) {
  if (!visible) {
    if (activeSelect === control.value) activeSelect = undefined
    return
  }
  if (activeSelect !== control.value) activeSelect?.blur()
  activeSelect = control.value ?? undefined
}

onBeforeUnmount(() => updateVisibility(false))

type Option = ManagedResourcePermission | 'individual'

function change(value: Option | undefined) {
  if (value === 'individual') {
    emit('individual')
    return
  }
  if (value && levels.value.some(level => level === value)) emit('update:modelValue', [value])
}
const descriptions = { use: '使用资源', copy: '包含使用，可生成独立副本' }
</script>

<template>
  <ElSelect ref="control" class="grant-permission-select" popper-class="grant-permission-options" :class="{ 'has-mixed-permissions': mixed }"
    :model-value="currentOption" :aria-label="label" :placeholder="placeholder"
    size="small" @update:model-value="change" @visible-change="updateVisibility">
    <el-option v-for="level in levels"
      :key="level" :value="level" :label="managedPermissionLabels[level]">
      <span>{{ managedPermissionLabels[level] }}</span><small class="permission-option-description">{{ descriptions[level] }}</small>
    </el-option>
    <el-option v-if="allowIndividual" class="permission-individual-option" value="individual" label="各自授权">
      <span>各自授权</span><small class="permission-option-description">逐人选择等级</small>
    </el-option>
  </ElSelect>
</template>

<style scoped>
.grant-permission-select { width: 100%; min-width: 0; max-width: 176px; }
.has-mixed-permissions :deep(.el-select__placeholder) { color: var(--text); }
.permission-option-description { margin-inline-start: 12px; color: var(--muted); font-size: 12px; }
:global(.grant-permission-options .permission-individual-option) { border-top: 1px solid var(--line); }
</style>
