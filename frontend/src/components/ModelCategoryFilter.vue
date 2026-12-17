<script setup lang="ts">
import { modelCategoryOptions, type ModelCategoryFilter } from '@/modelConfiguration'

const category = defineModel<ModelCategoryFilter>({ required: true })
</script>

<template>
  <el-select :model-value="category" class="filter-field model-category-filter" aria-label="模型类型"
    :clearable="category !== 'all'" @update:model-value="category = $event ?? 'all'">
    <el-option label="全部类型" value="all" />
    <el-option v-for="option in modelCategoryOptions" :key="option.value" :label="option.label" :value="option.value" />
  </el-select>
</template>

<style scoped>
.model-category-filter { flex: 0 0 120px; width: 120px; }
</style>
