<script setup lang="ts">
defineProps<{ version?: string }>()
</script>

<template>
  <small class="preview-label">调试</small>
  <span v-if="version" class="debug-version">{{ version }}</span>
</template>

<style scoped>
.preview-label {
  flex:none; padding:2px 6px; border-radius:4px; background:var(--soft); color:var(--accent);
  font-size:11px; line-height:16px; font-weight:550; white-space:nowrap;
}
.debug-version { color:var(--muted); font-size:12px; font-weight:400; overflow-wrap:anywhere; }
</style>
