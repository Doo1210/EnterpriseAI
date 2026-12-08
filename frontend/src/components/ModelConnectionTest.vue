<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'

const props = defineProps<{ result?: { type: 'success' | 'error'; text: string } }>()
const emit = defineEmits<{ test: [] }>()
const feedback = useTemplateRef<HTMLDivElement>('feedback')

watch(() => props.result, result => {
  if (result) feedback.value?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}, { flush: 'post' })
</script>

<template>
  <div class="model-connection-test">
    <el-button @click="emit('test')">测试连接</el-button>
    <div v-if="result" ref="feedback" class="model-connection-test-feedback">
      <el-alert :type="result.type" :title="result.text" :closable="false" show-icon />
    </div>
  </div>
</template>

<style scoped>
.model-connection-test { display: grid; justify-items: start; gap: 8px; }
.model-connection-test-feedback { width: 100%; min-width: 0; overflow-wrap: anywhere; }
</style>
