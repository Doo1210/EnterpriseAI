<script setup lang="ts">
import { Check } from 'lucide-vue-next'

const theme = defineModel<string>({ required: true })
const choices = [
  { value: 'blue', label: '蓝色' },
  { value: 'red', label: '红色' },
  { value: 'light-green', label: '浅绿色' },
  { value: 'navy', label: '深蓝色' },
  { value: 'cyan', label: '青色' },
  { value: 'black', label: '黑色' },
]
</script>

<template>
  <p>选择后立即应用到当前账号的工作门户和管理后台。</p>
  <div class="themes" role="radiogroup" aria-label="外观主题">
    <label v-for="choice in choices" :key="choice.value">
      <input v-model="theme" type="radio" name="theme" :value="choice.value" />
      <span class="swatch" :style="{ background: `var(--palette-${choice.value})` }">
        <Check v-if="theme === choice.value" :size="14" :stroke-width="3" aria-hidden="true" />
      </span>
      {{ choice.label }}
    </label>
  </div>
  <div class="preview" aria-hidden="true">
    <svg viewBox="0 0 440 212" fill="currentColor">
      <rect width="440" height="212" rx="10" fill="white" />
      <rect x="12" y="10" width="18" height="18" rx="5" />
      <rect x="16" y="14" width="6" height="6" rx="1.5" fill="white" />
      <rect x="21" y="19" width="5" height="5" rx="1" fill="none" stroke="white" />
      <rect x="38" y="16" width="46" height="6" rx="3" fill="#a4adbe" />
      <rect x="113" y="9" width="56" height="20" rx="5" fill="var(--soft)" />
      <rect x="125" y="16" width="32" height="6" rx="3" />
      <rect x="184" y="16" width="32" height="6" rx="3" fill="#d6dbe5" />
      <circle cx="418" cy="19" r="10" fill="var(--soft)" />
      <circle cx="418" cy="19" r="5" />
      <path d="M0 38H102V212H10Q0 212 0 202Z" fill="#f6f7fa" />
      <rect x="10" y="50" width="82" height="20" rx="6" fill="var(--action-fill)" />
      <g color="var(--action-ink)">
        <path d="M20 60h8m-4-4v8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
        <rect x="35" y="57" width="36" height="6" rx="3" fill="currentColor" />
      </g>
      <path d="M20 87h49M20 106h58M20 125h40M20 144h53" stroke="#d6dbe5" stroke-width="6" stroke-linecap="round" />
      <rect x="284" y="51" width="111" height="26" rx="11" fill="var(--soft)" />
      <rect x="298" y="61" width="83" height="6" rx="3" opacity=".55" />
      <path d="M152 88Q153 98 163 99Q153 100 152 110Q151 100 141 99Q151 98 152 88" />
      <path d="M175 99h163M175 115h202M175 131h121" stroke="#d6dbe5" stroke-width="6" stroke-linecap="round" />
      <rect x="143" y="157" width="252" height="36" rx="12" fill="none" stroke="currentColor" stroke-opacity=".42" />
      <circle cx="375" cy="175" r="11" fill="var(--action-fill)" />
      <path d="M375 180v-10m-4 4 4-4 4 4" stroke="var(--action-ink)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" />
    </svg>
  </div>
</template>

<style scoped>
p { margin: 0 0 14px; font-size: 13px; line-height: 20px; color: var(--muted); }
.themes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 12px; }
label {
  position: relative; display: flex; align-items: center; justify-content: center; gap: 9px;
  min-height: 44px; border-radius: 10px; box-shadow: inset 0 0 0 1px var(--line); cursor: pointer;
}
input { position: absolute; inset: 0; margin: 0; opacity: 0; width: 100%; height: 100%; cursor: pointer; }
label:hover { box-shadow: inset 0 0 0 1px var(--line-strong); }
label:has(:checked) { background: var(--soft); color: var(--accent); box-shadow: inset 0 0 0 1.5px var(--action-border, var(--accent)); font-weight: 600; }
label:has(:focus-visible) { outline: 2px solid var(--accent); outline-offset: 3px; }
.swatch { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; color: var(--action-ink); }
.preview {
  margin-top: 16px; border-radius: 12px; padding: 4% 11%; color: var(--accent);
  background: linear-gradient(140deg, var(--soft), color-mix(in srgb, var(--action-fill) 14%, white));
}
.preview svg { display: block; width: 100%; filter: drop-shadow(0 4px 9px #24396817); }
@media (max-width: 480px) {
  .themes { gap: 6px; }
  label { flex-direction: column; padding-block: 10px; gap: 5px; font-size: 13px; }
  .preview { padding: 6% 8%; }
}
</style>
