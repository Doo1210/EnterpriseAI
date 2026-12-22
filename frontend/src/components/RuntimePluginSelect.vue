<script setup lang="ts">
import type { RuntimePlugin } from '@/runtimePlugins'

defineProps<{ label: string; options: Record<string, RuntimePlugin> }>()
const selection = defineModel<string>({ required: true })
</script>

<template>
  <el-select v-model="selection" class="runtime-plugin-select" :aria-label="label" popper-class="runtime-options">
    <el-option v-for="(plugin, id) in options" :key="id" :value="id" :label="plugin.name">
      <span>{{ plugin.name }}</span>
      <small aria-hidden="true">{{ plugin.hint }}</small>
    </el-option>
  </el-select>
</template>

<style>
.runtime-options .el-select-dropdown__item {
  display: grid; align-content: center; gap: 2px; height: auto; min-height: 54px;
  padding: 8px 16px; line-height: 20px; max-width: calc(100vw - 44px); white-space: normal;
}
.runtime-options .el-select-dropdown__item small { color: var(--muted); font-size: 12px; line-height: 17px; font-weight: 400; }
@media (max-width: 380px) {
  .runtime-plugin-select .el-select__placeholder { font-size: 12px; }
}
</style>
