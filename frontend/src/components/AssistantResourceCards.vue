<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ConnectorTool } from '@/connectorTools'
import McpServiceDialog from './McpServiceDialog.vue'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
import { ChevronRight, Search, UsersRound, type LucideIcon } from 'lucide-vue-next'
import AssistantCard from './AssistantCard.vue'

export type ReferenceKind = '技能' | 'MCP' | '知识' | '能力扩展'
export interface ReferenceCard {
  id: string
  name: string
  description?: string
  source: string
  project?: boolean
  detail?: RouteLocationRaw
  mcpTools?: ConnectorTool[]
  bindings?: string[]
  status?: string
  reason?: string
}

const props = defineProps<{ kind: ReferenceKind; label: string; icon?: LucideIcon; items: ReferenceCard[]; readOnly: boolean; embedded?: boolean; localFilters?: boolean }>()
const emit = defineEmits<{ remove: [id: string]; removeProject: [id: string]; openProject: [id: string] }>()
const access = useAssetAccessStore()
const searchLabel = computed(() => '搜索已添加' + props.label)
const emptyLabel = computed(() => (props.items.length ? '没有符合条件的' : '尚未添加') + props.label)
const viewedMcpId = ref('')
const viewedMcp = computed(() => {
  const item = props.items.find(row => row.id === viewedMcpId.value)
  if (item?.mcpTools) return { id: item.id, name: item.name, tools: item.mcpTools }
})
const route = useRoute()
const router = useRouter()
// 保留助理列表自身的 q 和 page，详情返回时只恢复当前配置项的筛选。
function filterField(key: 'refSearch' | 'refSource') {
  if (props.localFilters) return ref('')
  return computed({
    get: () => typeof route.query[key] === 'string' ? String(route.query[key]) : '',
    set: (value: string) => { void router.replace({ query: { ...route.query, [key]: value || undefined } }) },
  })
}
const search = filterField('refSearch')
const source = filterField('refSource')
// 技能、MCP 和知识只按关键词筛选，旧链接中的 refSource 也不再限制列表。
const sources = computed(() => props.kind === '能力扩展'
  ? [...new Set(props.items.map(item => item.source).filter(Boolean))] : [])
const visible = computed(() => {
  if (props.embedded) return props.items
  const query = search.value.trim().toLocaleLowerCase()
  return props.items.filter(item => (!source.value || !sources.value.includes(source.value) || source.value === item.source)
    && (!query || [item.name, item.description].some(value => value?.toLocaleLowerCase().includes(query))))
})
</script>

<template>
  <section class="reference-cards" :aria-label="'已添加的' + label">
    <div v-if="!embedded && (items.length > 1 || search)" class="reference-filters">
      <el-input v-model="search" :prefix-icon="Search" :aria-label="searchLabel" :placeholder="searchLabel"
        clearable @keydown.enter.prevent />
      <el-select v-if="sources.length > 1" v-model="source" :aria-label="label + '来源'" placeholder="全部来源" clearable :value-on-clear="''">
        <el-option v-for="item in sources" :key="item" :label="item" :value="item" />
      </el-select>
    </div>
    <div v-if="visible.length" class="reference-grid list-scroll">
      <AssistantCard v-for="item in visible" :key="(item.project ? 'project:' : 'library:') + item.id" class="reference-card"
        :kind="kind" :icon-component="icon" :name="item.name" :description="item.description || item.reason || '暂无用途说明'"
        :opens-dialog="!!item.mcpTools" @open="viewedMcpId = item.id"
        :detail="item.detail" :status="item.status" :unavailable-reason="item.reason">
        <template v-if="item.detail" #status>
          <ChevronRight class="reference-arrow" :size="16" aria-hidden="true" />
        </template>
        <template #metadata>
          <span v-if="item.mcpTools" class="mcp-tool-count">{{ access.mcpToolLabel(item.id, item.mcpTools.length) }}
            <ChevronRight :size="14" aria-hidden="true" />
          </span>
          <span v-if="item.source && item.source !== '我的'" class="reference-source" :class="{ local: item.project }">
            <UsersRound v-if="item.source.endsWith('授权')" :size="14" aria-hidden="true" />
            <span :title="item.source">{{ item.source }}</span>
          </span>
          <button v-if="item.project" class="reference-open" type="button" :aria-label="'打开' + item.name"
            @click="emit('openProject', item.id)">打开<ChevronRight :size="14" aria-hidden="true" /></button>
          <button v-if="!readOnly" class="reference-remove" type="button"
            @click="item.project ? emit('removeProject', item.id) : emit('remove', item.id)">移除</button>
          <span v-if="readOnly && !item.status && !item.reason" class="reference-bound">{{ embedded ? '已继承' : '已引用' }}</span>
          <small v-if="item.bindings?.length" class="binding-warning">移除将清空「{{ item.bindings.join('」「') }}」的资源绑定。</small>
        </template>
      </AssistantCard>
    </div>
    <el-empty v-else :description="emptyLabel" :image-size="72" />
    <McpServiceDialog v-if="viewedMcp" scope="readonly" :service="viewedMcp" @close="viewedMcpId = ''" />
  </section>
</template>

<style scoped>
.reference-cards { display: flex; flex-direction: column; min-width: 0; min-height: 0; container-type: inline-size; }
.reference-filters { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-bottom: 10px; }
.reference-filters > :deep(.el-input) { width: min(100%, 220px); }
.reference-filters > :deep(.el-select) { width: min(100%, 164px); }
.reference-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 268px), 1fr));
  gap: 14px; padding: 4px 5px 12px 4px; margin-inline: -4px;
}
.reference-card[data-resource-kind] { min-height: 122px; border-radius: 12px; }
.reference-card[data-resource-kind] :deep(.assistant-card-main) { min-height: 34px; gap: 9px; }
.reference-card :deep(:is(.resource-card-icon, .assistant-avatar)) { width: 34px; height: 34px; }
.reference-card :deep(:is(.resource-card-icon, .assistant-avatar) svg) { width: 19px; height: 19px; }
.reference-card :deep(.assistant-title) { flex: 1; font-size: 15px; }
.reference-card[data-resource-kind] :deep(.assistant-card-footer) { min-height: 30px; padding-block-end: 8px; }
.reference-arrow, .reference-bound { color: var(--muted); }
.mcp-tool-count { display: inline-flex; align-items: center; gap: 2px; color: var(--card-ink); white-space: nowrap; }
.binding-warning { flex-basis: 100%; color: var(--el-color-warning-dark-2); font-size: 12px; }
.reference-card:is(:hover, :focus-within) .reference-arrow { color: var(--card-ink); }
.reference-source { display: flex; align-items: center; gap: 5px; min-width: 0; flex: 1; color: var(--muted); }
.reference-source svg { flex: none; color: var(--card-ink); }
.reference-source span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.reference-bound, .reference-remove { margin-inline-start: auto; }
.reference-source.local { color:var(--accent); }
.reference-open { display:inline-flex; align-items:center; gap:2px; color:var(--accent); background:none; border:0; padding:2px; font:inherit; }
.reference-open:hover { background:var(--soft); border-radius:4px; }
.reference-open + .reference-remove { margin-inline-start:0; }
.reference-remove {
  position: relative; z-index: 1; padding: 2px 4px; margin-inline-end: -4px;
  background: transparent; border: 0; border-radius: 4px; font: inherit; color: var(--palette-red);
}
.reference-remove:is(:hover, :focus-visible) { color: var(--el-color-danger); background: var(--el-color-danger-light-9); }
@container (max-width: 410px) {
  .reference-filters > :deep(.el-input) { flex: 1 1 146px; }
  .reference-filters > :deep(.el-select) { flex: 1 1 112px; }
}
</style>
