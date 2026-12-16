<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import EtDrawingCanvas from './EtDrawingCanvas.vue'
import { parseDrawing, type DrawingEntity } from './etDrawing'
import type { DirectoryFile } from '@/workspaceDirectory'

const props = defineProps<{
  file: DirectoryFile
  indices?: number[]
}>()

const canvas = ref<InstanceType<typeof EtDrawingCanvas>>()
const drawing = computed(() => {
  try {
    return { ...parseDrawing(props.file.content), name: props.file.name }
  } catch {
    return undefined
  }
})
const selection = shallowRef<DrawingEntity[]>([])

watch([drawing, () => props.indices], async ([current, indices]) => {
  if (!current) return
  selection.value = [...new Set(indices)].flatMap(index => current.entities[index] ?? [])
  if (selection.value.length) {
    await nextTick()
    if (drawing.value === current) canvas.value?.revealSelection()
  }
}, { immediate: true })
</script>

<template>
  <EtDrawingCanvas v-if="drawing" ref="canvas" class="shared-drawing-canvas" :drawing="drawing" :selection="selection"
    :loading="false" preview-only @select="selection = $event" />
  <p v-else role="status">无法预览此图纸，请下载后检查 DXF 文件内容。</p>
</template>

<style scoped>
.shared-drawing-canvas { min-height: min(50vh, 420px); }
</style>
