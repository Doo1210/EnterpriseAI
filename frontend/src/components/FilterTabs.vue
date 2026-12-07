<script setup lang="ts" generic="Value extends string">
import { useId, useTemplateRef, watch } from 'vue'

defineProps<{
  label: string
  options: readonly { value: Value; label: string }[]
}>()

const selection = defineModel<Value>({ required: true })
const groupName = useId()
const tabs = useTemplateRef<HTMLDivElement>('tabs')

watch([tabs, selection], ([group]) => {
  const option = group?.querySelector('input:checked')?.parentElement
  if (!group || !option) return

  const track = group.getBoundingClientRect()
  const selected = option.getBoundingClientRect()
  if (selected.left < track.left) group.scrollLeft += selected.left - track.left
  else if (selected.right > track.right) group.scrollLeft += selected.right - track.right
}, { flush: 'post' })
</script>

<template>
  <div ref="tabs" class="page-segments" role="radiogroup" :aria-label="label">
    <label v-for="option in options" :key="option.value" class="page-segment">
      <input type="radio" :name="groupName" :value="option.value" :checked="selection === option.value"
        @change="selection = option.value" />
      <span>{{ option.label }}</span>
    </label>
  </div>
</template>
