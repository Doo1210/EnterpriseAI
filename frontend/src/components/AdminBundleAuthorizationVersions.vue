<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ authorizedVersion?: string; currentVersion: string }>()
const hasVersionDifference = computed(() => props.authorizedVersion !== undefined && props.authorizedVersion !== props.currentVersion)
</script>

<template>
  <span v-if="!hasVersionDifference" class="bundle-version-number">v{{ currentVersion }}</span>
  <dl v-else class="bundle-versions">
    <div class="bundle-version-field bundle-version-outdated">
      <dt>授权版本</dt>
      <dd>v{{ authorizedVersion }}</dd>
    </div>
    <div class="bundle-version-field">
      <dt>现有版本</dt>
      <dd>v{{ currentVersion }}</dd>
    </div>
  </dl>
</template>

<style scoped>
.bundle-versions {
  display: flex; flex-wrap: wrap; align-items: baseline; gap: 3px 10px; margin: 0;
  color: var(--text-secondary); font-size: 12px; line-height: 1.5;
}
.bundle-version-field { display: flex; flex-wrap: wrap; gap: 2px 4px; }
.bundle-version-number, .bundle-version-field dd { color: var(--text); font-weight: 600; font-variant-numeric: tabular-nums; }
.bundle-version-number { display: block; font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
.bundle-versions dd { margin: 0; overflow-wrap: anywhere; }
.bundle-version-outdated dd { color: var(--el-color-warning-dark-2); }
</style>
