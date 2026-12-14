<script setup lang="ts">
import { ElTooltip } from 'element-plus'

defineProps<{ path?: string; disabled?: boolean }>()
</script>

<template>
  <ElTooltip :content="path?.replaceAll(' / ', '/')" :disabled="disabled || !path"
    placement="top" :show-after="200" :hide-after="0" :enterable="false" :persistent="false"
    :trigger-keys="[]" :popper-style="{ maxWidth: 'min(480px, calc(100vw - 24px))', whiteSpace: 'normal', overflowWrap: 'anywhere' }">
    <slot />
  </ElTooltip>
</template>
