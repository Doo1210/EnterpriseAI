<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { ShieldAlert } from 'lucide-vue-next'
import type { Resource } from '@/stores/platform'
import { toolPresentation } from '@/toolPresentation'

const props = defineProps<{ tool: Resource; detail?: RouteLocationRaw; authorizedCount?: number; unavailableReason?: string; opensDialog?: boolean; compact?: boolean }>()
const emit = defineEmits<{ open: [] }>()
const presentation = computed(() => toolPresentation(props.tool))
const identifier = computed(() => props.tool.toolIdentifier?.trim() || props.tool.id)
</script>

<template>
  <component :is="detail ? RouterLink : 'article'" class="tool-catalog-card resource-card-elevated"
    :class="{ 'tool-catalog-card-compact': compact }"
    v-bind="detail ? { to: detail } : {}" :aria-label="detail ? `查看工具说明：${tool.name}` : tool.name">
    <div class="tool-catalog-body">
      <div class="tool-catalog-header">
        <span class="tool-catalog-icon" :data-category="presentation.category" aria-hidden="true">
          <component :is="presentation.icon" :size="18" :stroke-width="1.8" />
        </span>
        <div class="tool-catalog-identity">
          <button v-if="opensDialog && !detail" type="button" class="tool-catalog-name" :title="tool.name"
            aria-haspopup="dialog" @click="emit('open')">{{ tool.name }}</button>
          <strong v-else :title="tool.name">{{ tool.name }}</strong>
          <code :title="identifier">{{ identifier }}</code>
        </div>
        <div v-if="$slots.status || tool.status !== '可用' || unavailableReason || tool.risk === '高敏'" class="tool-catalog-badges"
          :class="{ 'tool-catalog-badges-with-status': $slots.status }">
          <slot name="status" />
          <span v-if="tool.status !== '可用' || unavailableReason" class="tool-catalog-badge">{{ !detail && tool.status === '停用' ? '已停用' : '暂不可用' }}</span>
          <span v-if="tool.risk === '高敏'" class="tool-catalog-badge"><ShieldAlert :size="12" aria-hidden="true" />高敏</span>
        </div>
      </div>
      <p v-if="!compact" class="tool-catalog-description" :title="tool.description">{{ tool.description || '暂无用途说明' }}</p>
    </div>
    <p v-if="unavailableReason" class="tool-catalog-notice">{{ unavailableReason }}</p>
    <footer v-if="$slots.actions || $slots.versions || authorizedCount !== undefined" class="tool-catalog-footer">
      <div v-if="$slots.actions" class="tool-catalog-actions"><slot name="actions" /></div>
      <div v-if="$slots.versions || authorizedCount !== undefined" class="resource-card-footer-details">
        <div v-if="$slots.versions" class="tool-catalog-versions"><slot name="versions" /></div>
        <span v-if="authorizedCount !== undefined" class="resource-card-authorization-count">已授权 {{ authorizedCount }} 人</span>
      </div>
    </footer>
  </component>
</template>

<style scoped>
.tool-catalog-card { display: flex; flex-direction: column; min-width: 0; }
.tool-catalog-card:is(:hover, :focus-within, :focus-visible) strong { color: var(--accent); }
.tool-catalog-body { display: grid; flex: 1; align-content: start; gap: 6px; min-width: 0; padding: 10px 12px; }
.tool-catalog-card-compact .tool-catalog-body { padding-block-end: 2px; }
.tool-catalog-header { display: flex; align-items: center; gap: 10px; min-width: 0; }
.tool-catalog-icon {
  display: grid; flex: none; width: 36px; height: 36px; place-items: center; border-radius: 10px;
  background: var(--soft); color: var(--accent);
}
.tool-catalog-icon[data-category='表格与数据'] { background: #eeebff; color: #694bc3; }
.tool-catalog-icon[data-category='网页与浏览器'] { background: #e1f5ee; color: #117657; }
.tool-catalog-icon[data-category='其他工具'] { background: #edf0f7; color: #536178; }
.tool-catalog-identity { display: grid; flex: 1; gap: 2px; min-width: 0; }
.tool-catalog-identity > *, .tool-catalog-description { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tool-catalog-identity strong, .tool-catalog-name { color: var(--text); font-size: 15px; font-weight: 650; line-height: 1.35; }
.tool-catalog-name { justify-self: start; max-width: 100%; padding: 0; border: 0; background: transparent; text-align: start; }
.tool-catalog-name:is(:hover, :focus-visible) { color: var(--accent); }
.tool-catalog-identity code, .tool-catalog-description { color: var(--text-secondary); line-height: 1.45; }
.tool-catalog-identity code { font-size: 12px; }
.tool-catalog-description { margin: 0; font-size: 13px; }
.tool-catalog-badges { display: grid; flex: none; justify-items: end; gap: 3px; }
.tool-catalog-badges-with-status { align-self: start; }
.tool-catalog-badge { display: inline-flex; align-items: center; gap: 3px; padding: 2px 6px; border-radius: var(--radius-pill); background: #fff3df; color: #694311; font-size: 11px; white-space: nowrap; }
.tool-catalog-notice { margin: 0 12px 8px; color: var(--text-secondary); font-size: 12px; overflow-wrap: anywhere; }
.tool-catalog-footer { display: grid; grid-template-columns: minmax(0, 1fr); padding: 0 12px 10px; }
.tool-catalog-versions { min-inline-size: 0; }
.tool-catalog-actions { display: flex; gap: 6px; min-width: 0; }
@media (hover: hover) and (pointer: fine) {
  .tool-catalog-footer > * { grid-area: 1 / 1; }
  .tool-catalog-actions { opacity: 0; pointer-events: none; }
  .tool-catalog-card:is(:hover, :focus-within) .tool-catalog-actions { opacity: 1; pointer-events: auto; }
  .tool-catalog-card:is(:hover, :focus-within) .tool-catalog-actions + .resource-card-footer-details {
    opacity: 0; pointer-events: none;
  }
}
@media (hover: none), (pointer: coarse) {
  .tool-catalog-actions + .resource-card-footer-details { margin-top: 6px; }
}
</style>
