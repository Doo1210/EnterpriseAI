<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import { Bot, Ellipsis, UsersRound, type LucideIcon } from 'lucide-vue-next'
import { assistantIcon } from '@/assistantIcons'
import { formatEffectivePermissions } from '@/resourceGovernance'

interface AssistantCardGrant {
  authorizationLabel: string
  permissions: string[]
}

defineProps<{
  name: string; description?: string; icon?: string; iconComponent?: LucideIcon; detail?: RouteLocationRaw
  compact?: boolean; metadata?: string; opensDialog?: boolean
  authorizedCount?: number; authorizationOnRight?: boolean; grant?: AssistantCardGrant; unavailableReason?: string
}>()
const emit = defineEmits<{ open: [] }>()
</script>

<template>
  <article class="assistant-card resource-card-elevated" :class="{ 'assistant-card-compact': compact }" :aria-label="name">
    <div class="assistant-card-body">
      <div class="assistant-card-main">
        <span class="assistant-avatar" aria-hidden="true"><component :is="iconComponent ?? assistantIcon(icon) ?? Bot" :size="26" :stroke-width="1.65" /></span>
        <div class="assistant-card-identity">
          <h2 class="assistant-title" :title="name">
            <RouterLink v-if="detail" class="assistant-card-link" :to="detail" :aria-haspopup="opensDialog ? 'dialog' : undefined">{{ name }}</RouterLink>
            <button v-else-if="opensDialog" type="button" class="assistant-card-link" aria-haspopup="dialog" @click="emit('open')">{{ name }}</button>
            <template v-else>{{ name }}</template>
          </h2>
          <slot name="subtitle" />
        </div>
        <div v-if="$slots.status" class="assistant-card-status"><slot name="status" /></div>
        <el-dropdown v-if="$slots.more" class="assistant-more-menu" trigger="click" placement="bottom-end" :persistent="false">
          <button type="button" class="assistant-more" :aria-label="`更多操作：${name}`"><Ellipsis :size="19" aria-hidden="true" /></button>
          <template #dropdown><el-dropdown-menu><slot name="more" /></el-dropdown-menu></template>
        </el-dropdown>
      </div>
      <slot name="content">
        <p class="assistant-card-description" :title="description">{{ description }}</p>
      </slot>
      <p v-if="unavailableReason" class="assistant-card-notice">暂不可用 · {{ unavailableReason }}</p>
    </div>
    <footer v-if="$slots['footer-action']" class="assistant-card-footer">
      <div class="assistant-card-footer-action"><slot name="footer-action" /></div>
    </footer>
    <footer v-else-if="!compact || $slots.actions || $slots.versions || grant || authorizedCount !== undefined || metadata" class="assistant-card-footer">
      <div v-if="$slots.actions" class="assistant-card-actions"><slot name="actions" /></div>
      <div class="resource-card-footer-details">
        <div class="assistant-card-access">
          <template v-if="grant">
            <span class="assistant-grant-icon" aria-hidden="true"><UsersRound :size="14" /></span>
            <span class="assistant-card-owner">{{ grant.authorizationLabel }}</span>
            <template v-if="grant.permissions.length">
              <span aria-hidden="true">｜</span>
              <span class="assistant-card-permissions">{{ formatEffectivePermissions(grant.permissions) }}</span>
            </template>
          </template>
          <span v-else-if="authorizedCount && !authorizationOnRight">已授权 {{ authorizedCount }} 人</span>
          <span v-else-if="metadata" class="assistant-card-metadata" :title="metadata">{{ metadata }}</span>
          <div v-if="$slots.versions" class="assistant-card-versions"><slot name="versions" /></div>
        </div>
        <span v-if="authorizationOnRight && authorizedCount !== undefined" class="resource-card-authorization-count">已授权 {{ authorizedCount }} 人</span>
      </div>
    </footer>
  </article>
</template>

<style scoped>
.assistant-card {
  position: relative; display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere;
}
.assistant-card-body { flex: 1; padding: 14px 14px 8px; }
.assistant-card-main { display: flex; align-items: center; gap: 10px; }
.assistant-avatar {
  display: grid; flex: none; place-items: center; width: 52px; height: 52px; border-radius: 12px;
  background: var(--soft); color: var(--accent);
}
.assistant-card-identity { flex: 1; min-width: 0; }
.assistant-title {
  overflow: hidden; margin: 0;
  text-overflow: ellipsis; white-space: nowrap; font-size: 18px; font-weight: 650; line-height: 1.35;
}
.assistant-card-link { color: inherit; }
button.assistant-card-link {
  display: block; max-width: 100%; padding: 0; border: 0; background: transparent; font: inherit;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: pointer;
}
.assistant-card-link:hover { color: var(--accent); }
.assistant-card-link::after { position: absolute; inset: 0; border-radius: 12px; content: ''; }
.assistant-card-link:focus-visible { outline: none; }
.assistant-card-link:focus-visible::after { outline: 2px solid var(--accent); outline-offset: 2px; }
.assistant-card-description {
  display: -webkit-box; overflow: hidden; block-size: 3em; margin: 8px 0 0; -webkit-box-orient: vertical;
  -webkit-line-clamp: 2; color: var(--text-secondary); font-size: 13px; line-height: 1.5;
}
.assistant-card-status, .assistant-more-menu { flex: none; align-self: start; }
.assistant-card-footer-action, .assistant-more-menu, .assistant-card-actions :deep(.assistant-card-action) { position: relative; z-index: 1; }
.assistant-more {
  display: grid; place-items: center; width: 30px; height: 30px; padding: 0; border: 0;
  border-radius: 7px; background: transparent; color: var(--text-secondary);
}
.assistant-more:is(:hover,:focus-visible) { background: var(--surface-hover); color: var(--text); }
.assistant-card-notice { margin: 8px 0 0; font-size: 12px; color: var(--text-secondary); }
.assistant-card-footer { display: grid; grid-template-columns: minmax(0, 1fr); padding: 0 14px 12px; }
.assistant-card-footer-action { justify-self: end; }
.assistant-card-versions { min-inline-size: 0; white-space: normal; }
.assistant-card-actions { display: flex; gap: 6px; min-inline-size: 0; }
.assistant-card-actions:not(:has(> *)) { display: none; }
.assistant-card-access {
  display: flex; flex: 1; align-items: center; gap: 4px; min-inline-size: 0; min-block-size: 36px;
  color: var(--text-secondary); font-size: 12px; line-height: 1.5; white-space: nowrap;
}
.assistant-grant-icon {
  display: grid; flex: none; place-items: center; width: 20px; height: 20px;
  border-radius: 5px; background: var(--soft); color: var(--accent);
}
.assistant-card-owner { min-inline-size: 0; overflow: hidden; text-overflow: ellipsis; }
.assistant-card-metadata { min-inline-size: 0; overflow: hidden; text-overflow: ellipsis; }
.assistant-card-permissions { flex: none; }
.assistant-card-compact .assistant-card-body { padding: 12px 14px 6px; }
.assistant-card-compact .assistant-card-body:last-child { padding-block-end: 12px; }
.assistant-card-compact .assistant-avatar { width: 40px; height: 40px; border-radius: 10px; }
.assistant-card-compact .assistant-avatar :deep(svg) { width: 22px; height: 22px; }
.assistant-card-compact .assistant-card-description { block-size: auto; margin-block-start: 6px; }
.assistant-card-compact .assistant-card-footer { padding-block-end: 10px; }
.assistant-card-compact .assistant-card-access { min-block-size: 20px; }
@media (hover: hover) and (pointer: fine) {
  .assistant-card-footer > * { grid-area: 1 / 1; }
  .assistant-card-actions { opacity: 0; pointer-events: none; }
  .assistant-card:is(:hover, :focus-within) .assistant-card-actions { opacity: 1; pointer-events: auto; }
  .assistant-card:is(:hover, :focus-within) .assistant-card-actions:has(> *) + .resource-card-footer-details {
    opacity: 0; pointer-events: none;
  }
}
</style>
