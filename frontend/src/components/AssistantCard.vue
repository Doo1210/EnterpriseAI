<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { Ellipsis, type LucideIcon } from 'lucide-vue-next'
import ResourceCardIcon from './ResourceCardIcon.vue'
import ResourceCardField from './ResourceCardField.vue'
import ResourceCardText from './ResourceCardText.vue'
import ResourceCardStatus from './ResourceCardStatus.vue'
import { isPluginType, type ResourceCardInfo, type ResourceCardKind } from '@/resourceCard'
import ResourceCardFooter from './ResourceCardFooter.vue'

const props = defineProps<ResourceCardInfo & {
  name: string; description?: string; kind?: ResourceCardKind; iconComponent?: LucideIcon; detail?: RouteLocationRaw
  compact?: boolean; status?: string; opensDialog?: boolean; unavailableReason?: string; assistantIconId?: string
  connectorId?: string
}>()
const hasVersion = computed(() => isPluginType(props.kind) && Boolean(props.bundle || props.currentVersion))
const cardStatus = computed(() => props.status || (props.unavailableReason?.trim() ? '暂不可用' : undefined))
const emit = defineEmits<{ open: [] }>()
</script>

<template>
  <article class="assistant-card resource-card-elevated" :data-resource-kind="kind"
    :class="{ 'assistant-card-compact': compact }" :aria-label="name">
    <div class="assistant-card-body">
      <div class="assistant-card-main">
        <span v-if="iconComponent" class="assistant-avatar" aria-hidden="true"><component :is="iconComponent" :size="22" :stroke-width="1.8" /></span>
        <ResourceCardIcon v-else-if="kind" :kind="kind" :assistant-icon-id="assistantIconId" :connector-id="connectorId" />
        <div class="assistant-card-identity">
          <div class="assistant-card-title-row">
            <h2 class="assistant-title">
              <RouterLink v-if="detail" class="assistant-card-link" :to="detail" :aria-haspopup="opensDialog ? 'dialog' : undefined">
                <ResourceCardText :text="name" />
              </RouterLink>
              <button v-else-if="opensDialog" type="button" class="assistant-card-link" aria-haspopup="dialog" @click="emit('open')">
                <ResourceCardText :text="name" />
              </button>
              <ResourceCardText v-else :text="name" />
            </h2>
            <div v-if="$slots.status || cardStatus" class="assistant-card-status">
              <ResourceCardStatus v-if="cardStatus" :status="cardStatus" :reason="unavailableReason" />
              <slot name="status" />
            </div>
          </div>
          <slot name="subtitle" />
          <small v-if="hasVersion && metadata" class="muted">{{ $slots.subtitle ? ' · ' : '' }}{{ metadata }}</small>
        </div>
        <div v-if="$slots.switch" class="assistant-card-switch"><slot name="switch" /></div>
        <el-dropdown v-if="$slots.more" class="assistant-more-menu" trigger="click" placement="bottom-end" :persistent="false">
          <button type="button" class="assistant-more" :aria-label="`更多操作：${name}`"><Ellipsis :size="19" aria-hidden="true" /></button>
          <template #dropdown><el-dropdown-menu><slot name="more" /></el-dropdown-menu></template>
        </el-dropdown>
      </div>
      <div class="resource-card-summary">
        <slot name="content">
          <ResourceCardField v-if="description" class="assistant-card-description" :text="description"
            :detail="detail" :opens-dialog="opensDialog" @open="emit('open')" />
        </slot>
      </div>
    </div>
    <ResourceCardFooter class="assistant-card-footer" :metadata="hasVersion ? undefined : metadata" :owned="owned"
      :bundle="hasVersion ? bundle : undefined" :current-version="hasVersion ? currentVersion : undefined"
      :grant="grant" :authorized-count="authorizedCount">
      <template v-if="$slots.actions" #actions><slot name="actions" /></template>
      <template v-if="$slots.metadata" #default><slot name="metadata" /></template>
    </ResourceCardFooter>
  </article>
</template>

<style scoped>
.assistant-card {
  position: relative; display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere;
}
.assistant-card[data-resource-kind] { min-height: 140px; container-type: inline-size; }
.assistant-card-body { flex: 1 0 auto; padding: 13px 13px 5px; }
.assistant-card[data-resource-kind] .assistant-card-body { padding-block: 10px 3px; }
.assistant-card-main { display: flex; align-items: center; gap: 10px; }
.assistant-card[data-resource-kind] .assistant-card-main { min-height: 42px; }
.assistant-avatar {
  display: grid; flex: none; place-items: center; width: 40px; height: 40px; border-radius: 12px;
  background: var(--soft); color: var(--accent);
}
.assistant-card-identity { flex: 1; min-width: 0; }
.assistant-card-title-row { display: flex; align-items: center; gap: 8px; }
.assistant-title {
  min-width: 0; overflow: hidden; margin: 0;
  text-overflow: ellipsis; white-space: nowrap; font-size: 16px; font-weight: 650; line-height: 1.35;
}
.assistant-card-link { display: block; max-width: 100%; color: inherit; }
button.assistant-card-link {
  padding: 0; border: 0; background: transparent; font: inherit; cursor: pointer;
}
.assistant-card-link:hover { color: var(--card-ink, var(--accent)); }
.assistant-card-link::after { position: absolute; inset: 0; border-radius: 12px; content: ''; }
.assistant-card-link:focus-visible { outline: none; }
.assistant-card-link:focus-visible::after { outline: 2px solid var(--accent); outline-offset: 2px; }
.assistant-card[data-resource-kind] .resource-card-summary {
  margin-top: 6px; font-size: 13px; line-height: 18px; min-block-size: 2lh;
}
.assistant-card[data-resource-kind] .assistant-card-description { line-height: inherit; }
.assistant-more-menu { flex: none; align-self: center; }
.assistant-card-switch, .assistant-more-menu { position: relative; z-index: 1; }
.assistant-more {
  display: grid; place-items: center; width: 30px; height: 30px; padding: 0; border: 0;
  border-radius: 7px; background: transparent; color: var(--text-secondary);
}
.assistant-more:is(:hover,:focus-visible) { background: var(--surface-hover); color: var(--text); }
.assistant-card-footer { flex-shrink: 0; padding: 0 13px 13px; }
.assistant-card[data-resource-kind] .assistant-card-footer { padding-block-end: 10px; }
@media (hover: hover) and (pointer: fine) {
  .assistant-card[data-resource-kind] .assistant-card-footer {
    min-height: 41px; padding-block-end: 7px; align-items: center;
  }
}
.assistant-card-compact:not([data-resource-kind]) .assistant-card-body { padding: 12px 14px 6px; }
.assistant-card-compact:not([data-resource-kind]) .resource-card-summary { margin-top: 6px; }
.assistant-card-body:last-child { padding-block-end: 12px; }
.assistant-card-compact:not([data-resource-kind]) .assistant-avatar { width: 40px; height: 40px; border-radius: 10px; }
.assistant-card-compact:not([data-resource-kind]) .assistant-avatar :deep(svg) { width: 22px; height: 22px; }
.assistant-card-compact:not([data-resource-kind]) .assistant-card-footer { min-height: 30px; padding-block-end: 10px; }
.assistant-card-status { display: inline-flex; flex: none; align-items: center; gap: 5px; }
@container (max-width: 295px) {
  .assistant-card-main, .assistant-card-title-row { gap: 6px; }
  .assistant-title { font-size: 15px; }
  .assistant-card-body { padding-inline: 10px; }
  .assistant-card-footer { padding-inline: 10px; }
}
@media (pointer: coarse) {
  .assistant-more { width: 44px; height: 44px; }
}
</style>
