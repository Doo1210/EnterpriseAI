<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElColorPickerPanel } from 'element-plus'
import { Check, ChevronDown } from 'lucide-vue-next'
import { isPreset, organizationThemes, parseTheme, themeHex, themeVars, type OrganizationTheme } from '@/themeColors'

const props = defineProps<{ applied: OrganizationTheme }>()
const theme = defineModel<OrganizationTheme>({ required: true })
const invalid = defineModel<boolean>('invalid', { required: true })
const appliedLabel = computed(() => isPreset(props.applied) ? organizationThemes[props.applied].name : props.applied.toUpperCase())
const hex = ref(themeHex(theme.value).toUpperCase())
const picking = ref(false)

function choose(value: OrganizationTheme) {
  theme.value = value
  invalid.value = false
  hex.value = themeHex(value).toUpperCase()
}

function editHex(value: string) {
  hex.value = value
  const parsed = parseTheme(value)
  invalid.value = !parsed
  if (parsed) theme.value = parsed
}

function pickColor(value?: string | null) {
  const parsed = value && parseTheme(value)
  if (parsed) choose(parsed)
}
</script>

<template>
  <section>
    <h2>平台主题色<small v-if="theme !== applied">当前使用{{ appliedLabel }}</small></h2>
    <div class="themes" role="radiogroup" aria-label="平台主题色">
      <label v-for="({ name }, value) in organizationThemes" :key="value" :style="themeVars(value)">
        <input type="radio" name="theme" :value="value" :aria-label="name"
          :checked="!invalid && theme === value" @change="choose(value)"
          :aria-describedby="applied === value ? 'applied-theme' : undefined" />
        <span class="swatch"><Check v-if="!invalid && theme === value" :size="17" :stroke-width="2.8" aria-hidden="true" /></span>
        <span>{{ name }}</span>
      </label>
    </div>
    <span id="applied-theme" hidden>使用中</span>
    <div class="custom">
      <el-popover v-model:visible="picking" trigger="click" placement="bottom-start" :width="298"
        :persistent="false" :show-arrow="false" :popper-style="{ padding: '10px' }">
        <template #reference>
          <button type="button" aria-label="打开调色盘" :aria-expanded="picking"
            :class="picking || (!invalid && !isPreset(theme)) ? 'selected' : 'theme-secondary'">
            <i :style="{ backgroundColor: themeHex(theme) }" aria-hidden="true"></i>
            <ChevronDown :size="14" aria-hidden="true" />
          </button>
        </template>
        <ElColorPickerPanel class="palette" :border="false" color-format="hex" :model-value="themeHex(theme)"
          @update:model-value="pickColor" />
      </el-popover>
      <el-input :model-value="hex" aria-label="平台主题色 HEX 色号" :aria-invalid="invalid" placeholder="#RRGGBB"
        :aria-describedby="invalid ? 'hex-error' : undefined" spellcheck="false" autocomplete="off"
        @update:model-value="editHex" @blur="!invalid && choose(theme)" @keydown.enter.prevent="!invalid && choose(theme)">
        <template #prefix>HEX</template>
      </el-input>
    </div>
    <div v-if="invalid" id="hex-error" role="alert">请输入 3 位或 6 位十六进制色号，如 #2E5BFF</div>
  </section>
</template>

<style scoped>
h2 { margin: 0 0 14px; font-size: 15px; font-weight: 600; }
small { margin-left: 12px; font-size: 12px; color: var(--muted); font-weight: 400; }
.themes { display: flex; gap: 4px; justify-content: space-between; }
label {
  position: relative; display: grid; justify-items: center; min-width: 42px; gap: 9px;
  font-size: 13px; color: var(--muted); cursor: pointer;
}
label input { position: absolute; inset: 0; width: 100%; height: 100%; cursor: pointer; margin: 0; opacity: 0; }
.swatch {
  display: grid; place-items: center; background: var(--action-fill); color: var(--action-ink);
  width: 32px; height: 32px; border-radius: 50%; outline-offset: 3px;
}
label:has(:checked) { color: var(--text); font-weight: 600; }
label:hover .swatch { outline: 2px solid var(--line); }
input:checked + .swatch { outline: 2px solid var(--accent); }
label:has(:focus-visible) { outline: 2px solid var(--accent); outline-offset: 5px; border-radius: 4px; }
.custom { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 10px; margin-top: 14px; }
.custom button {
  display: flex; align-items: center; gap: 8px; height: 36px; padding: 0 11px; border: 1px solid var(--admin-control-border);
  background: var(--surface); border-radius: var(--admin-control-radius); font-size: 13px; color: var(--text-secondary);
}
.custom button.selected { border-color: var(--accent); color: var(--accent); }
.custom i { width: 18px; height: 18px; border-radius: 4px; box-shadow: inset 0 0 0 1px #0002; }
.custom :deep(.el-input__prefix) { font-size: 12px; margin-right: 10px; color: var(--muted); }
.custom :deep(input) { font-family: ui-monospace, monospace; }
.custom :deep(.el-input__wrapper:has([aria-invalid=true])) { box-shadow: inset 0 0 0 1px var(--palette-red); }
[role=alert] { margin-top: 6px; color: var(--palette-red); font-size: 12px; }
.palette { width: 100%; padding: 0; }
.palette :deep(.el-color-svpanel) { width: calc(100% - 22px); }
.palette :deep(.el-color-picker-panel__wrapper) { margin: 0; }
.palette :deep(.el-color-picker-panel__footer) { display: none; }
</style>
