<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage, type InputInstance } from 'element-plus'
import { Copy } from 'lucide-vue-next'

const props = defineProps<{ id: string }>()
const input = ref<InputInstance>()

async function copyId() {
  try {
    await navigator.clipboard.writeText(props.id)
    ElMessage.success('已复制助理 ID')
  } catch {
    input.value?.select()
    ElMessage.warning('已选中助理 ID，请手动复制')
  }
}
</script>

<template>
  <el-input ref="input" :model-value="id" aria-label="助理 ID" class="assistant-id-input" readonly>
    <template #append><el-button :icon="Copy" aria-label="复制助理 ID" @click="copyId">复制</el-button></template>
  </el-input>
</template>

<style scoped>
.assistant-id-input :deep(.el-input__inner) { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12px; }
</style>
