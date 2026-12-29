<script setup lang="ts">
import { useListPaging } from '@/useListPaging'
import ListPagination from '@/components/ListPagination.vue'
import { useRoute } from 'vue-router'
import { computed, useId } from 'vue'
import { Search } from 'lucide-vue-next'
import { pluginTypeLabel } from '@/extensionCatalog'
import type { AssetType } from '@/assetAccess'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { usePlatformStore } from '@/stores/platform'
import AssetDiscovery from './AssetDiscovery.vue'
import AssetLibraryTabs from './AssetLibraryTabs.vue'
import PageHeader from './PageHeader.vue'

const props = defineProps<{
  type: AssetType
  title?: string
  discover: boolean
  customDiscovery?: boolean
  includeApplications?: boolean
  searchLabel: string
  count: number
}>()
const search = defineModel<string>('search', { required: true })
const access = useAssetAccessStore()
const platform = usePlatformStore()
const searchId = useId()
const title = computed(() => props.title ?? pluginTypeLabel(props.type))
const showAssetDiscovery = computed(() => props.discover && !props.customDiscovery)
const discoveryEntries = computed(() => {
  if (!showAssetDiscovery.value && !props.includeApplications) return []
  const term = search.value.trim().toLowerCase()
  return access.discoveryEntries.filter(({ asset }) => (props.type === 'MCP' ? access.isMcpAsset(asset) : asset.type === props.type)
    && (!props.includeApplications || !access.hasAccess(asset, platform.currentUser.id))
    && `${asset.name} ${asset.description}`.toLowerCase().includes(term))
})
const resultCount = computed(() => (showAssetDiscovery.value ? 0 : props.count) + discoveryEntries.value.length)
const route = useRoute()
const paging = useListPaging({
  directory: () => 'portal:' + title.value, total: () => resultCount.value,
  filters: () => [route.query.tab, search.value],
})
const pageEntries = computed(() => paging.slice(discoveryEntries.value, showAssetDiscovery.value ? 0 : props.count))
</script>

<template>
  <section class="page-surface page-with-control-inset list-page asset-catalog" :data-asset-type="type" :aria-label="title">
    <PageHeader :title="title">
      <template v-if="$slots.actions && !discover" #actions><slot name="actions" /></template>
      <div class="page-toolbar page-tab-toolbar">
        <slot name="tabs"><AssetLibraryTabs :type="type" /></slot>
        <div class="page-toolbar-filters asset-catalog-filters">
          <slot name="filters" />
          <el-input :id="searchId" v-model="search" :aria-label="searchLabel" class="filter-field asset-catalog-search" clearable>
            <template #prefix>
              <label :for="searchId" class="asset-search-label"><Search :size="16" aria-hidden="true" />{{ searchLabel }}</label>
            </template>
          </el-input>
          <p class="asset-catalog-count" role="status">{{ resultCount }} 项{{ type === '工具' ? '工具' : title === 'MCP' ? ' MCP' : title }}</p>
        </div>
      </div>
    </PageHeader>

    <AssetDiscovery v-if="showAssetDiscovery || $slots.cards" :type="type" :entries="pageEntries" :bind-viewport="paging.bind" :search="search">
      <template v-if="!showAssetDiscovery && count && $slots.cards" #default><slot name="cards" :paging="paging" /></template>
      <template v-if="!showAssetDiscovery && $slots.empty" #empty><slot name="empty" /></template>
    </AssetDiscovery>
    <slot v-if="!showAssetDiscovery" :paging="paging" />
    <ListPagination v-if="type !== '工具'" :paging="paging" />
  </section>
</template>

<style scoped>
.asset-catalog {
  container-name: asset-catalog;
  background: var(--surface);
}
.asset-catalog-filters {
  flex: 1 1 min(280px, 100%);
  flex-wrap: nowrap;
}
.asset-catalog[data-asset-type='模型'] .asset-catalog-filters {
  flex-basis: min(400px, 100%);
  flex-wrap: wrap;
}
.asset-catalog[data-asset-type='模型'] .asset-catalog-search { flex: 1 1 140px; max-width: 280px; }
.asset-catalog-search {
  flex: 0 1 280px;
  min-width: 0;
  --filter-border: #8e8b8b;
  --filter-hover-border: var(--muted);
}
.asset-catalog-search :deep(.el-input__wrapper.is-focus) { outline: 2px solid var(--accent); outline-offset: 2px; }
.asset-catalog-search :deep(.el-input__prefix-inner) { pointer-events: auto; }
.asset-catalog-search :deep(.el-input__clear) { color: var(--muted); }
.asset-search-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-inline-end: 9px;
  color: var(--text-secondary);
  font-size: 13px;
  white-space: nowrap;
  cursor: text;
}
.asset-catalog-count {
  flex: none;
  margin: 0;
  margin-inline-start: auto;
  color: var(--muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.asset-catalog :deep(.asset-grid) {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-auto-rows: max-content;
  gap: 16px;
}
.asset-catalog :deep(.asset-empty) {
  margin: var(--page-body-start) var(--page-control-inline);
  padding-block: 30px;
}
@container asset-catalog (max-width: 520px) {
  .asset-catalog :deep(.asset-grid) { gap: 12px; }
}
@container asset-catalog (min-width: 700px) {
  .asset-catalog :deep(.asset-grid) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container asset-catalog (min-width: 1060px) {
  .asset-catalog :deep(.asset-grid) { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@container asset-catalog (min-width: 1420px) {
  .asset-catalog :deep(.asset-grid) { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
</style>
