<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { CodeXml, GripVertical, RefreshCw, Square } from 'lucide-vue-next'
import { projectLink } from '@/pluginProjects'

defineProps<{ projectId: string; docked?: boolean }>()
defineEmits<{ reload: []; stop: [] }>()

const bar = ref<HTMLElement>()
const position = defineModel<{ left: number; top: number }>()
const drag = ref<{ id: number; x: number; y: number }>()
let observer: ResizeObserver | undefined

function move(left: number, top: number) {
  const el = bar.value!
  const area = el.closest('main')!
  const clamp = (n: number, limit: number) => Math.max(8, Math.min(n, limit - 8))
  left = clamp(left, area.clientWidth - el.offsetWidth)
  top = clamp(top, area.clientHeight - el.offsetHeight)
  if (position.value?.left !== left || position.value.top !== top) position.value = { left, top }
}
function start(event: PointerEvent) {
  if (event.button !== 0 || !event.isPrimary || drag.value) return
  const handle = event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
  drag.value = { id: event.pointerId, x: event.clientX - bar.value!.offsetLeft, y: event.clientY - bar.value!.offsetTop }
}
function follow(event: PointerEvent) {
  const origin = drag.value
  if (origin?.id === event.pointerId) move(event.clientX - origin.x, event.clientY - origin.y)
}
function step(event: KeyboardEvent) {
  const arrows: Record<string, number[]> = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }
  const direction = arrows[event.key]
  if (!direction) return
  event.preventDefault()
  const distance = event.shiftKey ? 40 : 10
  move(bar.value!.offsetLeft + direction[0] * distance, bar.value!.offsetTop + direction[1] * distance)
}

onMounted(() => {
  const el = bar.value!
  observer = new ResizeObserver(() => {
    if (position.value) move(position.value.left, position.value.top)
  })
  observer.observe(el)
  observer.observe(el.closest('main')!)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div class="debug-layer" :class="{ moved: position, docked }">
    <div ref="bar" role="group" aria-label="调试工具栏" class="debug-toolbar" :class="{ dragging: drag }"
      :style="position && { left: position.left + 'px', top: position.top + 'px' }">
      <button class="grip" type="button" aria-label="移动调试工具栏" title="拖动或使用方向键移动，双击或按回车复位"
        @pointerdown="start" @pointermove="follow" @lostpointercapture="drag = undefined" @pointercancel="drag = undefined"
        @keydown="step" @dblclick="position = undefined" @keydown.enter.prevent="position = undefined" @keydown.space.prevent="position = undefined">
        <GripVertical :size="16" />
      </button>
      <button type="button" class="command" aria-label="重新加载" title="重新加载" @click="$emit('reload')">
        <RefreshCw :size="15" /><span>重新加载</span>
      </button>
      <button type="button" class="command stop" aria-label="停止调试" title="停止调试" @click="$emit('stop')">
        <Square :size="12" fill="currentColor" /><span>停止调试</span>
      </button>
      <i aria-hidden="true" />
      <RouterLink class="command" :to="projectLink(projectId)" aria-label="返回开发区" title="返回开发区">
        <CodeXml :size="16" /><span>返回开发区</span>
      </RouterLink>
    </div>
  </div>
</template>

<style scoped>
/* 零高度的定位层随主区域滚动保持可见，不拦截工具栏以外的点击。 */
.debug-layer { position:sticky; top:0; height:0; z-index:10; container-type:inline-size; }
.debug-toolbar {
  position:absolute; top:11px; right:clamp(12px,2.25cqw,24px); width:max-content;
  display:flex; align-items:center; gap:2px; padding:4px; border:1px solid var(--line);
  background:var(--surface); border-radius:11px; box-shadow:0 2px 5px #172b4d0b,0 4px 15px #172b4d12;
  user-select:none;
}
.moved .debug-toolbar { right:auto; }
.debug-layer.docked { position:static; height:auto; container-type:normal; }
.docked:not(.moved) .debug-toolbar { position:static; padding:0 8px 0 0; box-shadow:none; border:0; border-radius:0; border-right:1px solid var(--line); }
.dragging { box-shadow:0 6px 20px #172b4d26; }
.grip,.command {
  display:inline-flex; justify-content:center; align-items:center; gap:6px; height:32px; padding:0 9px;
  background:transparent; border:0; border-radius:6px; color:var(--text-secondary); font-size:13px;
  font-weight:550; white-space:nowrap;
}
.grip { padding:0 3px; touch-action:none; cursor:grab; color:var(--hint); }
.dragging .grip { cursor:grabbing; }
.command:hover,.grip:hover,.dragging .grip { color:var(--accent); background:var(--soft); }
.stop svg,.stop:hover { color:var(--palette-red); }
.stop:hover { background:var(--palette-red-soft,#fff1f1); }
i { height:16px; width:1px; margin:0 3px; background:var(--line-strong); }
.debug-layer:not(.moved) + :deep(.page .page-title-row) { padding-right:370px; }
@container (max-width: 740px) {
  .command span { display:none; }
  .command { width:34px; padding:0; }
  .grip { width:26px; }
  .debug-layer:not(.moved) + :deep(.page .page-title-row) { padding-right:178px; }
  .debug-layer:not(.moved) + :deep(.page .page-title-start) { column-gap:6px; }
}
@container (max-width: 600px) {
  .debug-layer.docked:not(.moved) { order:1; flex:0 0 100%; display:flex; justify-content:center; padding:3px 0; border-top:1px solid var(--line); }
  .docked:not(.moved) .debug-toolbar { padding:0; border:0; }
}
@container (min-width: 350px) and (max-width: 600px) {
  .docked:not(.moved) .command { width:auto; padding-inline:6px; }
  .docked:not(.moved) .command span { display:inline; }
}
</style>
