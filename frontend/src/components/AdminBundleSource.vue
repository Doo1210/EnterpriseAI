<script setup lang="ts">
import { ArrowUpRight, Package } from 'lucide-vue-next'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import type { AdminPlugin } from '@/stores/organizationAdminData'

defineProps<{ bundle: AdminPlugin; compact?: boolean }>()
const admin = useOrganizationAdminStore()
const canOpenBundle = computed(() => admin.canVisitAdmin('admin-plugins'))
</script>

<template>
  <component :is="canOpenBundle ? RouterLink : 'span'"
    v-bind="canOpenBundle ? { to: { name: 'admin-plugins', params: { id: bundle.id } } } : {}"
    class="bundle-source" :class="{ 'bundle-source-compact': compact }"
    :title="`${bundle.name} · 组织版本 v${bundle.version}`"
    :aria-label="canOpenBundle ? `查看来源 Bundle：${bundle.name}，组织版本 v${bundle.version}` : undefined">
    <Package :size="14" aria-hidden="true" />
    <span class="bundle-source-name">{{ compact ? '来源 Bundle' : bundle.name }}</span>
    <span class="bundle-source-version">v{{ bundle.version }}</span>
    <span v-if="!compact && bundle.loadStatus !== '已加载'" class="bundle-source-version">{{ bundle.loadStatus }}</span>
    <ArrowUpRight v-if="canOpenBundle" :size="13" aria-hidden="true" />
  </component>
</template>

<style scoped>
.bundle-source {
  position: relative; z-index: 1; display: inline-flex; align-items: center; gap: 6px;
  max-width: 100%; color: var(--text-secondary); line-height: 1.5;
}
a.bundle-source:is(:hover, :focus-visible) { color: var(--accent); }
.bundle-source svg, .bundle-source-version { flex: none; }
.bundle-source-name { min-width: 0; overflow-wrap: anywhere; }
.bundle-source-version { font-variant-numeric: tabular-nums; }
.bundle-source-compact { font-size: 12px; }
</style>
