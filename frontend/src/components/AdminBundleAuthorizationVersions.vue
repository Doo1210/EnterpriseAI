<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ authorizedVersion?: string; currentVersion: string }>()
const hasVersionDifference = computed(() => props.authorizedVersion !== undefined && props.authorizedVersion !== props.currentVersion)
</script>

<template>
  <span v-if="!hasVersionDifference" class="bundle-version-number">v{{ currentVersion }}</span>
  <span v-else class="bundle-versions">
    <span>授权 v{{ authorizedVersion }}</span> <span>→ 组织 v{{ currentVersion }}</span>
  </span>
</template>

<style scoped>
.bundle-version-number, .bundle-versions { color: var(--muted); overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.bundle-versions > span { display: inline-block; max-width: 100%; }
</style>
