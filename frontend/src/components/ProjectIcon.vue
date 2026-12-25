<script setup lang="ts">
import { pluginTypes, type ProjectInfo } from '@/pluginProjects'
defineProps<{ type: ProjectInfo['type'] }>()
</script>

<template>
  <span class="project-icon" :class="type" aria-hidden="true">
    <component :is="pluginTypes[type].icon" :size="19" :stroke-width="1.8" />
  </span>
</template>

<style scoped>
.project-icon { width:38px; height:38px; border-radius:10px; background:var(--soft); color:var(--accent); flex:none; display:grid; place-items:center; }
.session { color:#7151b5; background:#f1edff; }
.resource { color:#15826d; background:#e5f7f1; }
.connector { color:#b16c21; background:#fff3df; }
.tool { color:#426e9f; background:#e8f2fc; }
.draft { color:#576680; background:#eef2f8; }
</style>
