<script setup lang="ts">
import { ElSwitch } from 'element-plus'

defineProps<{ enabled: boolean; label: string; disabled?: boolean }>()
const emit = defineEmits<{ change: [enabled: boolean] }>()
</script>

<template>
  <ElSwitch class="portal-entry-toggle" :model-value="enabled" :disabled="disabled" :aria-label="label"
    :width="35" @change="emit('change', $event === true)" />
</template>

<style scoped>
.portal-entry-toggle { --el-switch-on-color: #36466a; --el-switch-off-color: color-mix(in srgb, var(--muted) 72%, var(--surface)); }
.portal-entry-toggle :deep(.el-switch__core) { height: 20px; border-radius: var(--radius-pill); }
.portal-entry-toggle :deep(.el-switch__action) { box-shadow: 0 1px 3px #20284735; }
@media (pointer: coarse) { .portal-entry-toggle { min-height: 44px; } }
</style>
