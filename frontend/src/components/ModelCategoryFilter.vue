<script setup lang="ts">
import { computed } from 'vue'
import { modelCategoryOptions, type ModelCategoryFilter } from '@/modelConfiguration'

const props = defineProps<{ portal?: boolean }>()
const category = defineModel<ModelCategoryFilter>({ required: true })
const options = computed(() => props.portal ? modelCategoryOptions.filter(option => option.portal) : modelCategoryOptions)
</script>

<template>
  <el-select :model-value="category" class="filter-field model-category-filter" aria-label="模型类型"
    :clearable="category !== 'all'" @update:model-value="category = $event ?? 'all'">
    <el-option label="全部类型" value="all" />
    <el-option v-for="option in options" :key="option.value" :label="option.label" :value="option.value" />
  </el-select>
</template>

<style scoped>
.model-category-filter { flex: 0 0 120px; width: 120px; }
</style>
