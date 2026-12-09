<script setup lang="ts">
import { ElSwitch } from 'element-plus'

defineProps<{ enabled: boolean; label: string }>()
const emit = defineEmits<{ change: [enabled: boolean] }>()
</script>

<template>
  <div class="portal-entry-switch" :data-enabled="enabled">
    <span aria-hidden="true">{{ enabled ? '已启用' : '已停用' }}</span>
    <ElSwitch class="portal-entry-toggle" :model-value="enabled" :aria-label="label"
      :width="42" @change="emit('change', $event === true)" />
  </div>
</template>

<style scoped>
.portal-entry-switch { display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: 12px; white-space: nowrap; }
.portal-entry-switch[data-enabled='true'] { color: var(--accent-hover); }
.portal-entry-toggle { --el-switch-off-color: color-mix(in srgb, var(--muted) 72%, var(--surface)); }
.portal-entry-toggle :deep(.el-switch__core) { height: 22px; border-radius: var(--radius-pill); }
.portal-entry-toggle :deep(.el-switch__action) { box-shadow: 0 1px 3px #20284735; }
</style>
