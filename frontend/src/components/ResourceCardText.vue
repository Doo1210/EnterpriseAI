<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { ElTooltip } from 'element-plus'

const props = withDefaults(defineProps<{ text: string; variant?: 'title' | 'identifier' | 'description' }>(), { variant: 'title' })
const textTag = computed(() => props.variant === 'identifier' ? 'code' : 'span')
const content = useTemplateRef<HTMLElement>('content')
const truncated = ref(false)

function measure() {
  const el = content.value
  truncated.value = !!el && (props.variant === 'description'
    ? el.scrollHeight > el.clientHeight
    : el.scrollWidth > el.clientWidth)
}

watch(content, (el, _, onCleanup) => {
  if (!el) return
  const observer = new ResizeObserver(measure)
  observer.observe(el)
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })
watch(() => props.text, measure, { flush: 'post' })
</script>

<template>
  <component :is="textTag" ref="content" :class="`card-${variant}-text`">{{ text }}</component>
  <ElTooltip v-if="truncated && content" virtual-triggering :virtual-ref="content"
    :placement="variant === 'title' ? 'top' : 'right'"
    :fallback-placements="variant === 'title' ? ['bottom', 'right', 'left'] : ['left', 'top', 'bottom']"
    :offset="variant === 'description' ? 18 : 10" :popper-class="`resource-${variant}-tip`"
    :show-after="220" :hide-after="100" :persistent="false">
    <template #content><component :is="textTag" class="card-full-text">{{ text }}</component></template>
  </ElTooltip>
</template>

<style scoped>
.card-title-text, .card-identifier-text {
  position: relative; z-index: 1; display: block; width: fit-content; max-width: 100%;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.card-description-text {
  display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
}
:global(.el-popper.resource-title-tip),
:global(.el-popper.resource-identifier-tip),
:global(.el-popper.resource-description-tip) {
  max-width: min(380px, calc(100vw - 32px)); font-size: 13px; line-height: 1.6;
}
.card-full-text {
  display: block; max-height: calc(100dvh - 48px); overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere;
}
</style>
