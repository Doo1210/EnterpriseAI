<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import ResourceCardText from './ResourceCardText.vue'

defineProps<{ text: string; identifier?: boolean; detail?: RouteLocationRaw; opensDialog?: boolean }>()
const emit = defineEmits<{ open: [] }>()
</script>

<template>
  <component :is="detail ? RouterLink : opensDialog ? 'button' : 'p'"
    v-bind="detail ? { to: detail, tabindex: -1 } : opensDialog ? { type: 'button', tabindex: -1, onClick: () => emit('open') } : {}"
    class="card-field" :class="identifier ? 'card-identifier' : 'card-description'">
    <ResourceCardText :text="text" :variant="identifier ? 'identifier' : 'description'" />
  </component>
</template>

<style scoped>
/* 标识和描述在整卡点击层上方，沿用标题的链接或弹窗操作。 */
.card-field {
  position: relative; z-index: 1; display: block; width: 100%; margin: 0; padding: 0;
  border: none; background: none; text-align: start; color: var(--text-secondary);
  font-size: 13px; line-height: 1.5; overflow-wrap: anywhere;
}
.card-identifier { width: fit-content; max-width: 100%; font-size: 12px; }
</style>
