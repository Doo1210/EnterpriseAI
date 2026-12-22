<script setup lang="ts">
import { ElInputNumber } from 'element-plus'

const value = defineModel<number>({ required: true })
withDefaults(defineProps<{
  label: string
  unit?: string
  min?: number
  max?: number
}>(), { min: 1, max: Number.MAX_SAFE_INTEGER })

// Clearing the input while editing must not clear a dependent field's bounds.
function update(next: number | null | undefined) {
  if (next != null) value.value = next
}
</script>

<template>
  <div class="number-row">
    <span>{{ label }}<small v-if="unit">（{{ unit }}）</small></span>
    <slot />
    <ElInputNumber :model-value="value" size="small" :min="min" :max="max" step-strictly
      :value-on-clear="value" :aria-label="label" @update:model-value="update" />
  </div>
</template>

<style scoped>
.number-row { display: flex; align-items: center; gap: 6px; min-height: 32px; }
.number-row > span { flex: 1; }
small { color: var(--muted); font-size: 12px; white-space: nowrap; }
.el-input-number { flex: none; width: 116px; }
.el-input-number :deep(.el-input--small .el-input__wrapper) { padding-inline: 27px; }
.el-input-number :deep(.el-input__inner) { font-size: 13px; font-variant-numeric: tabular-nums; outline: none; }
@media (max-width: 480px) {
  .number-row { gap: 4px; }
  .el-input-number { width: 112px; }
}
</style>
