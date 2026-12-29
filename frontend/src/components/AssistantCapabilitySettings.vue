<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { ElSwitch, ElTooltip } from 'element-plus'
import { ArrowUpRight, Boxes, Factory, FileCheck2, ShoppingCart, type LucideIcon } from 'lucide-vue-next'
import { groupTools, type ToolSection, type ToolTab } from '@/toolCatalog'
import type { DshTool } from '@/dshTools'
import { connectorIconUrl } from '@/connectorIcons'
import ResourceCardIcon from './ResourceCardIcon.vue'
import ResourceCardStatus from './ResourceCardStatus.vue'

export interface CapabilityCard {
  id: string
  name: string
  group?: ToolSection
  description?: string
  identifier?: string
  condition?: DshTool['condition']
  icon?: LucideIcon
  bound: boolean
  inherited?: boolean
  reason?: string
  bindings?: string[]
}

const props = defineProps<{
  items: CapabilityCard[]; label: string; icon: LucideIcon; readOnly: boolean; query: string; organization: boolean
  toolTab?: ToolTab
  projectTools?: CapabilityCard[]
}>()
const emit = defineEmits<{
  toggle: [id: string, enabled: boolean]
  toggleProject: [id: string, enabled: boolean]
  openProject: [id: string]
}>()
const headingId = useId()
const catalog = ref<HTMLElement>()
const connectorIcons = new Map<string, LucideIcon>([
  ['connection-demo-erp-procurement', ShoppingCart], ['connection-demo-mes-production', Factory],
  ['connection-demo-qms-quality', FileCheck2],
  ['connection-demo-erp-material', Boxes],
])
const groups = computed(() => {
  const query = props.query.trim().toLocaleLowerCase()
  const matches = (item: CapabilityCard) => !query || [item.name, item.identifier, item.description, item.group?.title, item.condition]
    .some(value => value?.toLocaleLowerCase().includes(query))
  const groups = groupTools(props.items, item => item.group ?? { key: 'connectors', title: '', source: 'connector', order: 0 })
  if (props.projectTools?.length) {
    groups.unshift({ key:'project', title:'本项目工具', order:0, source:'project', items:props.projectTools })
  }
  return groups.flatMap((group, index) => {
    const cards = group.title.toLocaleLowerCase().includes(query) ? group.items : group.items.filter(matches)
    if (!cards.length) return []
    return [{ ...group, cards, enabled: group.items.filter(item => item.bound).length,
      id: group.title ? `${headingId}-${index}` : undefined }]
  })
})
watch([() => props.query, () => props.toolTab], () => catalog.value?.scrollTo(0, 0))
</script>

<template>
  <div ref="catalog" class="capability-catalog list-scroll" role="region" :aria-label="'助理' + label">
    <section v-for="group in groups" :key="group.key" class="capability-group"
      :data-source="group.source" :data-category="group.title" :data-extension="group.extension?.category.value" :aria-labelledby="group.id">
      <h3 v-if="group.title" :id="group.id">
        {{ projectTools && group.source !== 'project' && group.source !== 'builtin' ? '资源库 · ' : '' }}{{ group.title }}
        <template v-if="projectTools || group.extension || group.source === 'builtin'">
          <span class="tool-count">已开启 {{ group.enabled }}/{{ group.items.length }}</span>
          <el-tag v-if="group.source === 'builtin' && toolTab === undefined" size="small" round disable-transitions>内置</el-tag>
          <span v-if="!readOnly && group.extension?.entryEnabled === false" class="entry-state">个人入口已关闭</span>
        </template>
      </h3>
      <div class="capability-grid" :class="group.title ? 'tool-grid' : 'connector-grid'">
        <article v-for="item in group.cards" :key="item.id" class="capability-card resource-card-elevated"
          :data-resource-kind="group.source === 'connector' ? '连接器' : '工具'" :aria-label="item.name">
          <ResourceCardIcon v-if="group.source === 'connector' && connectorIconUrl(item.id)"
            class="capability-icon" kind="连接器" :connector-id="item.id" />
          <span v-else class="capability-icon">
            <component :is="item.icon ?? connectorIcons.get(item.id) ?? icon" :size="group.title ? 18 : 22" aria-hidden="true" />
          </span>
          <div v-if="group.source === 'builtin'" class="capability-info builtin-info">
            <div class="builtin-title">
              <strong>{{ item.name }}</strong>
              <ResourceCardStatus v-if="item.condition" :status="item.condition" />
            </div>
            <code>{{ item.identifier }}</code>
          </div>
          <div v-else-if="group.source === 'project'" class="capability-info">
            <button type="button" class="tool-open" :aria-label="'打开' + item.name" @click="emit('openProject', item.id)">
              <strong>{{ item.name }}</strong><ArrowUpRight :size="14" />
            </button>
            <small>{{ item.description || '尚未填写工具说明' }}</small>
          </div>
          <ElTooltip v-else placement="top" :show-after="300" :persistent="false">
            <template #content>
              <div class="capability-tip">
                <strong>{{ item.name }}</strong>
                <code v-if="item.identifier">{{ item.identifier }}</code>
                <span v-if="item.description">{{ item.description }}</span>
              </div>
            </template>
            <div class="capability-info">
              <strong>{{ item.name }}</strong>
              <code v-if="item.identifier">{{ item.identifier }}</code>
              <small v-else-if="item.description">{{ item.description }}</small>
            </div>
          </ElTooltip>
          <el-tag v-if="item.inherited" size="small" effect="plain" disable-transitions>已继承</el-tag>
          <el-tag v-else-if="readOnly" size="small" effect="plain" disable-transitions :type="item.reason ? 'warning' : item.bound ? 'success' : 'info'">
            {{ item.reason && group.source !== 'connector' ? '暂不可用' : item.bound ? '已开启' : '已关闭' }}
          </el-tag>
          <el-switch v-else size="small" :model-value="item.bound" :aria-label="'启用' + label + ' ' + item.name"
            :disabled="group.source === 'connector' && !!item.reason && !item.bound"
            @change="group.source === 'project' ? emit('toggleProject', item.id, Boolean($event)) : emit('toggle', item.id, Boolean($event))" />
          <p v-if="group.source === 'builtin'" class="builtin-description">{{ item.description }}</p>
          <small v-if="item.reason" class="capability-warning">{{ item.reason }}</small>
          <small v-if="item.bindings?.length" class="capability-warning">关闭将清空「{{ item.bindings.join('」「') }}」的资源绑定。</small>
        </article>
      </div>
    </section>
    <p v-if="!groups.length" class="capability-empty" role="status">
      <template v-if="query.trim()">没有匹配的{{ label }}。</template>
      <template v-else-if="toolTab">此分类暂无工具。</template>
      <template v-else-if="readOnly">尚未开启{{ label }}。</template>
      <template v-else-if="organization">暂无可用的企业{{ label }}，请在「插件」中检查启用状态。</template>
      <template v-else>暂无可用{{ label }}，请先在「资源」中完成安装和认证。</template>
    </p>
  </div>
</template>

<style scoped>
.capability-catalog { container-type: inline-size; padding: 1px 3px 14px 1px; }
.capability-group { --group-ink: var(--muted); }
.capability-group + .capability-group { margin-top: 25px; }
.capability-group h3 { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin: 0 0 11px; font-size: 14px; font-weight: 650; line-height: 1.5; }
.tool-count, .entry-state { color: var(--muted); font-weight: 400; font-size: 12px; font-variant-numeric: tabular-nums; }
.capability-group[data-extension="resource"] { --group-ink: #128660; }
.capability-group[data-extension="workbench"] { --group-ink: #8051dc; }
.capability-grid { display: grid; grid-template-columns: repeat(var(--columns, 1), minmax(0, 1fr)); gap: 14px 12px; }
.connector-grid { gap: 16px; }
.capability-card[data-resource-kind] {
  display: grid; grid-template-columns: 36px minmax(0, 1fr) auto; align-items: start; align-content: start; gap: 6px 11px;
  min-width: 0; min-height: 68px; padding: 12px 13px; border-radius: 12px; --card-ink: var(--group-ink);
  --name-height: 21px;
}
.capability-card :is(.el-switch, .el-tag) { grid-column: 3; grid-row: 1; }
.capability-card .el-switch { height: var(--name-height); }
.connector-grid .capability-card {
  grid-template-columns: 44px minmax(0, 1fr) auto; column-gap: 12px; padding: 16px; min-height: 104px;
}
.connector-grid .capability-icon { width: 44px; height: 44px; border-radius: 12px; }
.connector-grid .capability-info { row-gap: 5px; }
.connector-grid .capability-info strong { font-size: 15px; }
.connector-grid .capability-info small { font-size: 13px; line-height: 1.5; }
.capability-icon {
  display: grid; place-items: center; height: 36px; border-radius: 10px; color: var(--group-ink);
  background: color-mix(in srgb, var(--group-ink) 12%, var(--surface));
}
.capability-info {
  display: grid; grid-column: 2 / -1; grid-row: 1; grid-template-columns: subgrid;
  row-gap: 3px; min-width: 0; line-height: 1.4;
}
.capability-info > * { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.capability-info strong { grid-column: 1; font-weight: 650; font-size: 14px; line-height: var(--name-height); color: var(--text); }
.capability-info :is(code, small) { grid-column: 1 / -1; }
.capability-info code, .capability-info small, .capability-empty { color: var(--muted); font-size: 12px; }
.capability-info code { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
.capability-info small {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; white-space: normal; overflow-wrap: anywhere;
}
.capability-tip { display: grid; gap: 4px; max-width: min(320px, calc(100vw - 52px)); overflow-wrap: anywhere; }
.capability-warning { grid-column: 1 / -1; color: var(--el-color-warning-dark-2); font-size: 12px; line-height: 1.45; overflow-wrap: anywhere; }
.capability-empty { margin: 0; padding: 20px 0; text-align: center; }
.capability-group[data-source="project"] { --group-ink:var(--accent); }
.tool-open { grid-column:1; display:flex; align-items:center; gap:4px; padding:0; border:0; background:none; color:var(--accent); text-align:start; }
.tool-open svg { flex:none; }
.tool-open strong { overflow:hidden; text-overflow:ellipsis; }
.tool-open:hover strong { color:var(--accent); }
.capability-group[data-source="builtin"] { --group-ink: #506e8d; }
.builtin-title { grid-column: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 3px 5px; }
.builtin-title :deep(.card-state) { padding-inline: 5px; font-size: 11px; }
.builtin-info code { white-space: normal; overflow-wrap: anywhere; }
.builtin-description { grid-column: 1 / -1; margin: 0; color: var(--text-secondary); font-size: 13px; line-height: 1.5; }
.capability-group[data-category="独立工具"] { --group-ink: #60728a; }
@container (min-width: 480px) { .tool-grid { --columns: 2; } }
@container (min-width: 726px) { .tool-grid { --columns: 3; } }
@container (min-width: 972px) { .tool-grid { --columns: 4; } }
.capability-group[data-source="builtin"] .tool-grid { --columns: 1; }
@container (min-width: 580px) { .capability-group[data-source="builtin"] .tool-grid { --columns: 2; } }
@container (min-width: 860px) { .capability-group[data-source="builtin"] .tool-grid { --columns: 3; } }
@container (min-width: 596px) { .connector-grid { --columns: 2; } }
@container (min-width: 902px) { .connector-grid { --columns: 3; } }
@container (max-width: 300px) {
  .connector-grid .capability-card { column-gap: 8px; padding-inline: 12px; }
}
</style>
