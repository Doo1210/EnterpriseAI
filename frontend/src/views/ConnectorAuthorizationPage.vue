<script setup lang="ts">
import { computed, ref } from 'vue'
import { QrCode, ShieldCheck } from 'lucide-vue-next'
import type { ConnectorView } from '@/stores/connectorAccounts'

const props = defineProps<{ view: ConnectorView; member: string }>()
const emit = defineEmits<{ finish: [result: 'accept' | 'reject', alternate: boolean] }>()
const link = computed(() => props.view.pending?.operation === 'link')
const bot = computed(() => props.view.provider === 'wecom')
const first = props.view.pending?.choices[0]
const choice = ref(first && (link.value ? props.view.app === first : props.view.identity?.endsWith(first)) ? 1 : 0)
</script>

<template>
  <section v-if="view.pending" class="demo-authorization" aria-label="模拟授权页面">
    <div class="permission">
      <span class="demo-tag">模拟授权页面</span>
      <QrCode v-if="bot" :size="60" aria-hidden="true" />
      <ShieldCheck v-else :size="38" aria-hidden="true" />
      <h2>{{ link ? '关联飞书应用' : bot ? '绑定企业微信机器人' : '授权使用' + view.connection.name }}</h2>
      <p>{{ member }} · {{ link ? '选择新建或已有的应用，完成后再登录飞书。' : view.connection.description }}</p>
      <fieldset v-if="view.pending.choices.length">
        <legend>{{ link ? '选择应用' : bot ? '选择机器人' : view.provider === 'dingtalk' ? '选择组织' : '选择工作区' }}</legend>
        <label v-for="(option, index) in view.pending.choices" :key="option">
          <input v-model="choice" type="radio" name="selection" :value="index" />
          {{ link ? (index === 0 ? '新建应用 · ' : '已有应用 · ') : '' }}{{ option }}
        </label>
      </fieldset>
      <p class="demo-note">仅演示授权结果，无需输入真实账号或扫码。</p>
      <div class="actions">
        <button type="button" @click="emit('finish', 'reject', false)">拒绝</button>
        <button class="accept" type="button" @click="emit('finish', 'accept', choice === 1)">
          {{ link ? '确认关联' : bot ? '模拟扫码确认' : '同意授权' }}
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.demo-authorization { display: grid; place-items: center; min-height: 100dvh; background: var(--surface-muted); padding: 16px; color: var(--text); }
.permission { width: min(430px, 100%); min-width: 0; padding: clamp(16px, 5vw, 36px); border: 1px solid var(--line);
  border-radius: 16px; background: var(--surface); display: grid; gap: 18px; overflow-wrap: anywhere; }
.demo-tag { font-size: 13px; color: var(--muted); }
svg { color: var(--accent); }
h2, p { margin: 0; }
p { line-height: 1.65; color: var(--text-secondary); }
.demo-note { font-size: 13px; color: var(--muted); }
fieldset { display: grid; min-width: 0; gap: 10px; margin: 0; padding: 12px; border: 1px solid var(--line); border-radius: 10px; }
legend { font-size: 13px; color: var(--muted); }
label { display: flex; gap: 6px; align-items: center; cursor: pointer; }
input { accent-color: var(--accent); }
.actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
button { border: 1px solid var(--line); background: var(--surface); border-radius: 9px; padding: 9px 15px; }
.accept { background: var(--accent); color: var(--on-accent); border-color: transparent; }
</style>
