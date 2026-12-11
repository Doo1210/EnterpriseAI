<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, ChevronDown, Cpu } from 'lucide-vue-next'
import { isConversationModel } from '@/modelConfiguration'
import { usePlatformStore, type Assistant } from '@/stores/platform'

const props = defineProps<{ assistant?: Assistant; disabled?: boolean; dropdown?: boolean; selection?: ReturnType<ReturnType<typeof usePlatformStore>['modelSelectionStatus']> }>()
const modelId = defineModel<string>({ required: true })
const platform = usePlatformStore()
const models = computed(() => platform.visibleResources.filter(isConversationModel))
const defaultModel = computed(() => props.selection ?? platform.modelSelectionStatus(props.assistant))
const selectedModel = computed(() => models.value.find(model => model.id === modelId.value))
const selectedValue = computed({
  get: () => modelId.value,
  set: (value: string) => { modelId.value = value },
})
const label = computed(() => selectedModel.value?.name ?? (modelId.value ? '原选模型已不可用' : defaultModel.value.model?.name ?? '暂无可用模型'))
const defaultLabel = computed(() => defaultModel.value.model ? `助理默认 · ${defaultModel.value.model.name}` : defaultModel.value.reason)
const modelOptions = computed(() => models.value.map(model => {
  const quota = platform.modelQuota(model.id)
  return { id: model.id, label: quota.reason ? `${model.name} · ${quota.reason}` : model.name, disabled: !quota.allowed }
}))
const picker = ref<HTMLSelectElement>()
const trigger = ref<HTMLButtonElement>()
const menuOpen = ref(false)

function open() {
  if (props.dropdown) {
    if (!trigger.value || trigger.value.disabled) return
    trigger.value.focus()
    if (!menuOpen.value) trigger.value.click()
    return
  }
  const select = picker.value
  if (!select || select.disabled) return
  select.focus()
  try {
    select.showPicker?.()
  } catch {
    // Browsers that block programmatic opening still support keyboard selection.
  }
}

defineExpose({ open })
</script>

<template>
  <el-dropdown v-if="dropdown" class="composer-model-dropdown" trigger="click" placement="top-end" :show-arrow="false"
    popper-class="conversation-model-popper" :disabled="disabled || !models.length"
    @visible-change="menuOpen = $event" @command="modelId = $event">
    <button ref="trigger" type="button" class="composer-model-trigger" aria-label="选择模型" :aria-expanded="menuOpen"
      :title="selectedModel ? label : defaultLabel" :disabled="disabled || !models.length">
      <span>{{ label }}</span><small v-if="!modelId && defaultModel.model">默认</small><ChevronDown :size="12" aria-hidden="true" />
    </button>
    <template #dropdown>
      <el-dropdown-menu>
        <el-dropdown-item command="">
          <span class="composer-model-option">{{ defaultLabel }}</span>
          <Check v-if="!modelId" :size="14" class="composer-model-check" aria-label="当前设置" />
        </el-dropdown-item>
        <el-dropdown-item v-for="model in modelOptions" :key="model.id" :command="model.id" :disabled="model.disabled">
          <span class="composer-model-option">{{ model.label }}</span>
          <Check v-if="model.id === modelId" :size="14" class="composer-model-check" aria-label="当前设置" />
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
  <label v-else class="composer-model-select" :class="{ 'is-disabled': disabled || !models.length }"
    :title="selectedModel ? label : defaultLabel">
    <Cpu :size="14" aria-hidden="true" />
    <span>{{ label }}</span>
    <ChevronDown :size="12" aria-hidden="true" />
    <select ref="picker" v-model="selectedValue" aria-label="选择模型" :disabled="disabled || !models.length">
      <option value="">{{ defaultLabel }}</option>
      <option v-if="modelId && !selectedModel" :value="modelId" disabled>原选模型不可用，请重新选择</option>
      <option v-for="model in modelOptions" :key="model.id" :value="model.id" :disabled="model.disabled">{{ model.label }}</option>
    </select>
  </label>
</template>

<style scoped>
.composer-model-select {
  position: relative;
  display: inline-flex;
  flex: 0 1 auto;
  align-items: center;
  gap: 5px;
  min-width: 48px;
  max-width: min(100%, var(--composer-model-max, 224px));
  min-height: var(--composer-model-height, 29px);
  padding-inline: 7px;
  border: 1px solid var(--composer-model-border, var(--line));
  border-radius: 6px;
  background: var(--composer-model-background, var(--surface));
  color: var(--composer-model-color, var(--text-secondary));
  font-size: 12px;
}
.composer-model-select span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.composer-model-select svg { flex: none; }
.composer-model-select select { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.composer-model-select:not(.is-disabled):hover { border-color: var(--composer-model-focus, var(--accent)); }
.composer-model-select:focus-within { outline: 2px solid var(--composer-model-focus, var(--accent)); outline-offset: 1px; }
.composer-model-select.is-disabled { opacity: .6; }
.composer-model-select select:disabled { cursor: default; }
.composer-model-dropdown { min-width: 0; max-width: 100%; }
.composer-model-trigger {
  display: inline-flex; align-items: center; gap: 5px; min-width: 0; max-width: 100%; min-height: 29px;
  padding-inline: 7px; border: 0; border-radius: 6px; background: transparent; color: var(--text-secondary); font-size: 13px;
}
.composer-model-trigger span, .composer-model-option { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.composer-model-trigger small, .composer-model-trigger svg { flex: none; color: var(--muted); }
.composer-model-trigger small { font-size: inherit; }
.composer-model-trigger:enabled:is(:hover, [aria-expanded='true']) { background: var(--surface-muted); color: var(--text); }
.composer-model-trigger:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.composer-model-trigger[aria-expanded='true'] svg { rotate: 180deg; }
.composer-model-trigger:disabled { opacity: .6; }
.composer-model-check { flex: none; margin-inline-start: auto; color: var(--accent); }
:global(.conversation-model-popper .el-dropdown-menu) { max-width: min(340px, calc(100vw - 28px)); }
:global(.conversation-model-popper .el-dropdown-menu__item) { gap: 8px; }
@container (max-width: 360px) { .composer-model-trigger small { display: none; } }
</style>
