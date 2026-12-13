<script setup lang="ts">
import { LayoutGrid, List } from 'lucide-vue-next'

const display = defineModel<string>({ required: true })
</script>

<template>
  <div class="admin-view-switch" role="group" aria-label="显示方式">
    <button type="button" aria-label="卡片视图" title="卡片视图" :aria-pressed="display !== 'list'" @click="display = 'cards'"><LayoutGrid :size="16" /></button>
    <button type="button" aria-label="列表视图" title="列表视图" :aria-pressed="display === 'list'" @click="display = 'list'"><List :size="18" /></button>
  </div>
</template>

<style scoped>
.admin-view-switch { display: inline-flex; align-items: center; flex: none; gap: 2px; padding: 3px; margin-inline-start: auto; background: var(--surface-hover); border-radius: 9px; }
button { display: grid; place-items: center; width: 32px; height: 28px; border: none; background: transparent; border-radius: 6px; color: var(--text-secondary); }
button[aria-pressed="true"] { background: var(--surface); color: var(--accent); box-shadow: 0 1px 4px #19274214; }
</style>
