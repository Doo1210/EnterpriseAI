<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { assistantIconOption, assistantIconOptions } from '@/assistantIcons'

const value = defineModel<string>()
const selected = computed(() => assistantIconOption(value.value))
defineProps<{ profile?: boolean; readOnly?: boolean }>()
const trigger = ref<HTMLButtonElement>()
const open = ref(false)
const optionsId = useId()

function chooseIcon(id: string) {
  value.value = id
  open.value = false
  trigger.value?.focus()
}
</script>

<template>
  <div class="assistant-icon-field" :class="{ 'assistant-icon-profile': profile }" @keydown.esc="open = false">
    <div v-if="profile" class="assistant-icon-preview" role="img" aria-label="助理图标预览" :title="selected.label">
      <component :is="selected.icon" :size="50" aria-hidden="true" />
    </div>
    <button v-else ref="trigger" type="button" class="el-button assistant-icon-picker" aria-label="选择助理图标"
      :aria-expanded="open" :aria-controls="optionsId" @click="open = !open">
      <component :is="selected.icon" aria-hidden="true" />
    </button>
    <div v-if="!readOnly" v-show="profile || open" :id="optionsId" class="assistant-icon-options" role="group" aria-label="可选助理图标">
      <el-button v-for="option in assistantIconOptions" :key="option.id" :title="option.label" :aria-label="option.label"
        :aria-pressed="option.id === selected.id" :class="{ selected: option.id === selected.id }" @click="chooseIcon(option.id)">
        <component :is="option.icon" :size="18" aria-hidden="true" />
      </el-button>
    </div>
  </div>
</template>

<style scoped>
.assistant-icon-field { position: relative; min-width: 0; }
.assistant-icon-picker.el-button { width: 44px; padding-inline: 0; color: var(--muted); background: var(--surface-muted); }
.assistant-icon-picker :deep(svg) { width: 18px; height: 18px; }
.assistant-icon-options {
  position: absolute; z-index: 2; inset-block-start: calc(100% + 6px); inset-inline-start: 0;
  display: grid; grid-template-columns: repeat(5, 32px); gap: 4px; width: max-content;
  padding: 8px; border: 1px solid var(--line); border-radius: var(--radius-surface); background: var(--surface);
  box-shadow: var(--el-box-shadow-light);
}
.assistant-icon-options > .el-button { width: 32px; height: 32px; margin: 0; padding: 0; border-radius: 7px; }
.assistant-icon-options > .el-button :deep(svg) { width: 18px; height: 18px; }
.assistant-icon-options > .selected { color: var(--accent); background: var(--soft); border-color: var(--accent); }
.assistant-icon-profile { display: grid; justify-items: center; gap: 10px; }
.assistant-icon-preview { display: grid; place-items: center; width: 132px; height: 132px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface-muted); color: var(--muted); }
.assistant-icon-preview :deep(svg) { width: 50px; height: 50px; }
.assistant-icon-profile .assistant-icon-options { position: static; padding: 0; border: 0; box-shadow: none; background: transparent; }
</style>
