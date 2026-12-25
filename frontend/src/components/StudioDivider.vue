<script setup lang="ts">
import { ref } from 'vue'

const { horizontal = false, label } = defineProps<{ horizontal?: boolean; label: string }>()
const emit = defineEmits<{ resize: [amount: number | null] }>()
const dragging = ref(false)
let previous = 0
const position = (e: PointerEvent) => horizontal ? e.clientY : e.clientX
function start(e: PointerEvent) {
  if (e.button !== 0) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  previous = position(e)
  dragging.value = true
}
function drag(e: PointerEvent) {
  if (!dragging.value) return
  emit('resize', position(e) - previous)
  previous = position(e)
}
function step(e: KeyboardEvent) {
  const keys = horizontal ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight']
  if (!keys.includes(e.key)) return
  e.preventDefault()
  emit('resize', keys[0] === e.key ? -16 : 16)
}
</script>

<template>
  <div class="studio-divider" :class="{ horizontal, dragging }" tabindex="0" role="separator"
    :aria-label="label" :aria-orientation="horizontal ? 'horizontal' : 'vertical'" :title="label + '，双击恢复默认大小'"
    @pointerdown.prevent="start" @pointermove="drag" @lostpointercapture="dragging = false"
    @keydown="step" @dblclick="emit('resize', null)" />
</template>

<style scoped>
.studio-divider { position:relative; flex:0 0 1px; background:var(--line); z-index:3; touch-action:none; cursor:col-resize; user-select:none; }
.horizontal { cursor:row-resize; }
.studio-divider::after { content:''; position:absolute; inset:0 -3px; }
.horizontal::after { inset:-3px 0; }
.studio-divider:hover,.dragging { background:var(--accent); box-shadow:0 0 0 1px var(--accent); }
</style>
