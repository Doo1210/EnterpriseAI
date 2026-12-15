<script setup lang="ts">
defineProps<{ name: string; source?: string; description?: string; reason?: string }>()
</script>

<template>
  <article class="binding-row">
    <div class="binding-info">
      <div class="binding-identity">
        <slot name="name"><strong>{{ name }}</strong></slot>
        <span v-if="source" class="binding-meta">{{ source }}</span>
      </div>
      <span v-if="description" class="binding-meta binding-description">{{ description }}</span>
      <span v-if="reason" class="binding-meta binding-warning">{{ reason }}</span>
    </div>
    <slot />
  </article>
</template>

<style scoped>
.binding-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; padding: 10px 0; }
.binding-row + .binding-row { border-top: 1px solid var(--line); }
.binding-info { display: grid; flex: 1 1 160px; gap: 3px; min-width: 0; line-height: 1.5; overflow-wrap: anywhere; }
.binding-identity { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; }
.binding-meta { color: var(--muted); font-size: 12px; }
.binding-warning { color: var(--el-color-warning-dark-2); }
</style>
