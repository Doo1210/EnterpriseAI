<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import EtDrawingCanvas from './EtDrawingCanvas.vue'
import { parseDrawing, type DrawingEntity } from './etDrawing'
import { reviewDrawingName, reviewDrawingSource, type EtReviewVersion } from './etReviewDrawing'

const props = defineProps<{
  version: EtReviewVersion
  indices?: number[]
}>()

const canvas = ref<InstanceType<typeof EtDrawingCanvas>>()
const source = computed(() => reviewDrawingSource(props.version))
const drawing = computed(() => ({ ...parseDrawing(source.value), name: reviewDrawingName(props.version) }))
const selection = shallowRef<DrawingEntity[]>([])

watch([drawing, () => props.indices], async ([current, indices]) => {
  selection.value = [...new Set(indices)].flatMap(index => current.entities[index] ?? [])
  if (selection.value.length) {
    await nextTick()
    if (drawing.value === current) canvas.value?.revealSelection()
  }
}, { immediate: true })
</script>

<template>
  <EtDrawingCanvas ref="canvas" class="shared-drawing-canvas" :drawing="drawing" :selection="selection"
    :loading="false" preview-only @select="selection = $event" />
</template>

<style scoped>
.shared-drawing-canvas { min-height: min(50vh, 420px); }
</style>
