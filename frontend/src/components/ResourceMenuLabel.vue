<script setup lang="ts">
defineProps<{ label: string; count: number }>()
</script>

<template>
  <span class="category-label">
    <span class="category-name">{{ label }}</span>
    <small class="category-count">{{ count }}</small>
  </span>
</template>

<style scoped>
.category-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.category-label { display: inline-flex; min-width: 0; align-items: center; gap: 5px; }
.category-count {
  flex: none; min-width: 20px; padding-inline: 5px; border-radius: var(--radius-pill); background: var(--surface-hover);
  color: var(--muted); text-align: center; font-size: 12px; line-height: 19px; font-weight: 550; font-variant-numeric: tabular-nums;
}
.page-tab[aria-pressed="true"] .category-count { background: var(--soft); color: var(--accent); font-weight: 650; }
@container (max-width: 1040px) {
  .category-label { gap: 3px; }
  .category-count { min-width: 17px; padding-inline: 4px; font-size: 11px; line-height: 17px; }
}
</style>
