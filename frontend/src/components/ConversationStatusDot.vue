<script setup lang="ts">
import type { HistoryRow } from './useConversationList'

defineProps<{ state: HistoryRow['status']['state'] }>()
</script>

<template>
  <i class="conversation-status-dot" :data-state="state" aria-hidden="true" />
</template>

<style scoped>
/* dsh light theme: idle, warning, success, error and the ongoing indicator. */
.conversation-status-dot {
  display: inline-block; flex: none; width: 6px; height: 6px; border-radius: 50%;
  background-color: #d4d4d4;
}
[data-state="waiting"] { background-color: #f59e0b; }
[data-state="done"], [data-state="manual"] { background-color: #22c55e; }
[data-state="failed"] { background-color: #ec1313; }
[data-state="running"] { background-color: #81858c; }
@media (prefers-reduced-motion: no-preference) {
  [data-state="running"] { animation: pulse 1.5s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity: .5; } }
}
</style>
