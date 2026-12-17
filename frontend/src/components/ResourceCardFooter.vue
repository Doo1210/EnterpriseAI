<script setup lang="ts">
import { computed } from 'vue'
import { UsersRound } from 'lucide-vue-next'
import type { ResourceCardInfo } from '@/resourceCard'
import { formatEffectivePermissions } from '@/resourceGovernance'
import AdminBundleAuthorizationVersions from './AdminBundleAuthorizationVersions.vue'

const props = defineProps<ResourceCardInfo>()
const hasInfo = computed(() => props.sourceLabel || props.metadata || props.currentVersion || props.bundle || props.grant || props.authorizedCount !== undefined)
</script>

<template>
  <div v-if="hasInfo || $slots.default || $slots.actions" class="resource-card-footer">
    <div v-if="hasInfo || $slots.default" class="resource-card-footer-details" :class="{ 'has-source': sourceLabel }">
      <div v-if="metadata || currentVersion || bundle || $slots.default" class="resource-card-elements">
        <slot><span v-if="metadata" class="resource-card-metadata">{{ metadata }}</span></slot>
        <AdminBundleAuthorizationVersions v-if="currentVersion" :current-version="currentVersion" />
        <AdminBundleAuthorizationVersions v-else-if="bundle" :current-version="bundle.version"
          :authorized-version="grant || authorizedCount ? bundle.authorizedVersion : undefined" />
      </div>
      <span v-if="sourceLabel" class="resource-card-source">{{ sourceLabel }}</span>
      <div v-if="grant || authorizedCount !== undefined" class="resource-card-access">
        <div v-if="grant" class="resource-card-grant">
          <UsersRound class="resource-card-grant-icon" :size="14" aria-hidden="true" />
          <span class="resource-card-owner" :title="grant.authorizationLabel">{{ grant.authorizationLabel }}</span>
          <template v-if="grant.permissions.length">
            <span aria-hidden="true">｜</span>
            <span class="resource-card-permissions">{{ formatEffectivePermissions(grant.permissions) }}</span>
          </template>
        </div>
        <span v-if="authorizedCount !== undefined" class="resource-card-authorization-count"><UsersRound class="resource-card-grant-icon" :size="14" aria-hidden="true" /> 已授权 {{ authorizedCount }} 人</span>
      </div>
    </div>
    <div v-if="$slots.actions" class="resource-card-actions"><slot name="actions" /></div>
  </div>
</template>

<style scoped>
.resource-card-footer { display: grid; grid-template-columns: minmax(0, 1fr); align-items: end; gap: 6px; }
.resource-card-actions { position: relative; z-index: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 7px; min-width: 0; }
.resource-card-actions:not(:has(> *)) { display: none; }
@media (hover: hover) and (pointer: fine) {
  .resource-card-footer > * { grid-area: 1 / 1; }
  .resource-card-actions { opacity: 0; pointer-events: none; }
  .resource-card-elevated:is(:hover, :focus-within) .resource-card-actions { opacity: 1; pointer-events: auto; }
  .resource-card-elevated:is(:hover, :focus-within) .resource-card-footer:has(> .resource-card-actions > *) > .resource-card-footer-details {
    opacity: 0; pointer-events: none;
  }
}
.resource-card-footer-details {
  display: flex; flex-wrap: wrap; align-items: flex-end; gap: 4px 10px; min-width: 0; min-height: 20px;
  color: var(--text-secondary); font-size: 12px; line-height: 1.5; font-variant-numeric: tabular-nums;
}
.resource-card-elements {
  display: flex; flex: 1 1 min-content; flex-wrap: wrap; align-items: center; gap: 3px 10px;
  max-width: 100%; overflow-wrap: anywhere;
}
.resource-card-metadata { word-break: keep-all; }
.resource-card-access {
  display: flex; flex-direction: column; align-items: flex-end; gap: 2px; min-width: 0; max-width: 100%;
  margin-inline-start: auto; white-space: nowrap;
}
.resource-card-grant, .resource-card-authorization-count { display: flex; align-items: center; gap: 3px; max-width: 100%; }
.resource-card-grant-icon { flex: none; margin-inline-end: 2px; color: var(--card-ink, var(--accent)); }
.resource-card-owner { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.assistant-card-footer .resource-card-footer-details:not(.has-source) { flex-wrap: nowrap; }
.assistant-card-footer .resource-card-elements { flex-basis: 0; min-width: 0; }
.assistant-card-footer .resource-card-access { flex: 0 1 auto; }
.has-source .resource-card-elements { flex-basis: max-content; }
.resource-card-source { color: var(--muted); overflow-wrap: anywhere; }
@container (max-width: 300px) {
  .resource-card-footer-details.has-source { column-gap: 5px; }
}
@media (prefers-reduced-motion: no-preference) {
  .resource-card-actions { transition: opacity .12s ease-out; }
}
</style>
