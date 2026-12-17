<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { ElSwitch, ElTooltip } from 'element-plus'
import {
  Boxes, ClipboardCheck, Factory, FileCheck2, FileCog, Headset, MessagesSquare, MonitorCog,
  ReceiptText, ShoppingCart, UserRound, UsersRound, Warehouse, type LucideIcon,
} from 'lucide-vue-next'
import { toolCategories, type ToolCategory } from '@/toolPresentation'

export interface CapabilityCard {
  id: string
  name: string
  category?: ToolCategory
  description?: string
  identifier?: string
  icon?: LucideIcon
  bound: boolean
  reason?: string
  bindings?: string[]
}

const props = defineProps<{ items: CapabilityCard[]; label: string; icon: LucideIcon; readOnly: boolean; query: string; organization: boolean }>()
const emit = defineEmits<{ toggle: [id: string, enabled: boolean] }>()
const headingId = useId()
const catalog = ref<HTMLElement>()
const connectorIcons = new Map<string, LucideIcon>([
  ['connection-demo-office-approvals', ClipboardCheck], ['connection-demo-erp-procurement', ShoppingCart],
  ['connection-demo-crm-sales', UsersRound], ['connection-demo-plm-engineering', FileCog],
  ['connection-demo-mes-production', Factory], ['connection-demo-wms-warehouse', Warehouse],
  ['connection-demo-qms-quality', FileCheck2], ['connection-demo-hr-employee', UserRound],
  ['connection-demo-finance-expenses', ReceiptText], ['connection-demo-it-service-desk', MonitorCog],
  ['connection-demo-after-sales', Headset], ['connection-demo-wecom-notifications', MessagesSquare],
  ['connection-demo-erp-material', Boxes],
])
const groups = computed(() => {
  const query = props.query.trim().toLocaleLowerCase()
  const matches = props.items.filter(item => !query || [item.name, item.identifier, item.description, item.category]
    .some(value => value?.toLocaleLowerCase().includes(query)))
  const categories = props.label === '工具' ? toolCategories : [undefined]
  return categories.flatMap((category, index) => {
    const cards = category ? matches.filter(item => item.category === category) : matches
    return cards.length ? [{ category, cards, id: category ? `${headingId}-${index}` : undefined }] : []
  })
})
watch(() => props.query, () => catalog.value?.scrollTo(0, 0))
</script>

<template>
  <div ref="catalog" class="capability-catalog list-scroll" role="region" :aria-label="'助理' + label">
    <section v-for="group in groups" :key="group.category ?? label" class="capability-group"
      :data-category="group.category" :aria-labelledby="group.id">
      <h3 v-if="group.category" :id="group.id">{{ group.category }}</h3>
      <div class="capability-grid" :class="group.category ? 'tool-grid' : 'connector-grid'">
        <article v-for="item in group.cards" :key="item.id" class="capability-card resource-card-elevated"
          :data-resource-kind="label" :aria-label="item.name">
          <span class="capability-icon">
            <component :is="item.icon ?? connectorIcons.get(item.id) ?? icon" :size="group.category ? 18 : 22" aria-hidden="true" />
          </span>
          <ElTooltip placement="top" :show-after="300" :persistent="false">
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
          <el-tag v-if="readOnly" size="small" effect="plain" disable-transitions :type="item.reason ? 'warning' : 'success'">
            {{ item.reason ? '暂不可用' : '已开启' }}
          </el-tag>
          <el-switch v-else size="small" :model-value="item.bound" :aria-label="'启用' + label + ' ' + item.name"
            @change="emit('toggle', item.id, Boolean($event))" />
          <small v-if="item.reason" class="capability-warning">{{ item.reason }}</small>
          <small v-if="item.bindings?.length" class="capability-warning">关闭将清空「{{ item.bindings.join('」「') }}」的资源绑定。</small>
        </article>
      </div>
    </section>
    <p v-if="!groups.length" class="capability-empty" role="status">
      <template v-if="query.trim()">没有匹配的{{ label }}。</template>
      <template v-else-if="readOnly">尚未开启{{ label }}。</template>
      <template v-else-if="organization">暂无可用的企业{{ label }}，请在「能力应用」中检查启用状态。</template>
      <template v-else>暂无可用{{ label }}，请先在资源库完成安装和认证。</template>
    </p>
  </div>
</template>

<style scoped>
.capability-catalog { container-type: inline-size; padding: 1px 3px 14px 1px; }
.capability-group { --group-ink: var(--accent); }
.capability-group + .capability-group { margin-top: 25px; }
.capability-group h3 { margin: 0 0 11px; font-size: 14px; font-weight: 650; line-height: 1.5; }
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
.connector-grid .capability-icon { height: 44px; border-radius: 12px; }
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
.capability-group:is([data-category="表格与数据"], [data-category="知识检索"]) { --group-ink: #128660; }
.capability-group:is([data-category="规划与任务"], [data-category="助理协作"]) { --group-ink: #8051dc; }
.capability-group:is([data-category="用户交互"], [data-category="移动端"]) { --group-ink: #0c948e; }
.capability-group:is([data-category="工程与设计"], [data-category="记忆管理"]) { --group-ink: #c57620; }
.capability-group[data-category="媒体处理"] { --group-ink: #ce4e86; }
.capability-group[data-category="网页与浏览器"] { --group-ink: #229951; }
.capability-group[data-category="定时任务"] { --group-ink: #625bd8; }
.capability-group[data-category="其他工具"] { --group-ink: #60728a; }
@container (min-width: 480px) { .tool-grid { --columns: 2; } }
@container (min-width: 726px) { .tool-grid { --columns: 3; } }
@container (min-width: 972px) { .tool-grid { --columns: 4; } }
@container (min-width: 596px) { .connector-grid { --columns: 2; } }
@container (min-width: 902px) { .connector-grid { --columns: 3; } }
@container (max-width: 300px) {
  .connector-grid .capability-card { column-gap: 8px; padding-inline: 12px; }
}
</style>
