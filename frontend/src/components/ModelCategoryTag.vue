<script setup lang="ts">
import { modelCategories, modelCategoryOf, type ModelCategory } from '@/modelConfiguration'

const props = defineProps<{ modelCategory?: ModelCategory }>()
</script>

<template>
  <span class="model-category-tag">{{ modelCategories[modelCategoryOf(props)].label }}</span>
</template>

<style scoped>
.model-category-tag {
  display: inline-flex;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--surface-muted);
  color: var(--muted);
  font-size: 12px;
  font-weight: 620;
  line-height: 1.5;
  white-space: nowrap;
}
</style>
