<script setup lang="ts">
import { pluginTypeLabel } from '@/extensionCatalog'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowUpRight, ChevronDown, ChevronRight, CircleAlert, CircleCheck, FileJson, History, ListFilter, X } from 'lucide-vue-next'
import PageHeader from '@/components/PageHeader.vue'
import ResourceCardIcon from '@/components/ResourceCardIcon.vue'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { assetMenu, assetLocation, packageListLocation, packageReferences } from '@/assetImportDetail'
import type { BusinessAssetImport } from '@/businessAssetPackage'
import { useBusinessAssetImportsStore } from '@/stores/businessAssetImports'

const props = defineProps<{ receipt: BusinessAssetImport }>()
const route = useRoute()
const router = useRouter()
const registry = useBusinessAssetImportsStore()
const admin = useOrganizationAdminStore()
const panel = ref<'原始清单' | '导入执行记录'>()
const report = computed(() => registry.summary(props.receipt))
const reused = computed(() => report.value.assets.filter(item => item.reused).length)
const references = computed(() => packageReferences(props.receipt))
const manifest = computed(() => {
  try { return JSON.parse(props.receipt.manifest) }
  catch { return undefined }
})
const timestamp = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Shanghai', hourCycle: 'h23' })
const clock = new Intl.DateTimeFormat('zh-CN', { timeStyle: 'medium', timeZone: 'Asia/Shanghai', hourCycle: 'h23' })
const rows = computed(() => report.value.assets.map(item => {
  const related = references.value.get(item.id)
  const count = related ? [...related.values()].reduce((sum, names) => sum + names.length, 0) : 0
  const kind = item.type === '知识库' ? '知识' as const : item.type
  const action = item.pending.length ? '前往配置' : '查看'
  return { ...item, related, count, kind, action }
}))
const onlyPending = computed(() => route.query.pending === '1' && report.value.pending > 0)
const visible = computed(() => onlyPending.value ? rows.value.filter(item => item.pending.length) : rows.value)
const expanded = computed(() => {
  if (typeof route.query.refs === 'string') return new Set(route.query.refs.split(',').filter(Boolean))
  const first = rows.value.find(item => item.group === 'agents' && item.count)
  return new Set(first ? [first.id] : [])
})
function toggleReferences(id: string) {
  const ids = new Set(expanded.value)
  if (ids.has(id)) ids.delete(id)
  else ids.add(id)
  void router.replace({ query: { ...route.query, refs: [...ids].join(',') } })
}
function togglePending() {
  void router.replace({ query: { ...route.query, pending: onlyPending.value ? undefined : '1' } })
}
const originalGroups = computed(() => {
  const groups = new Map<string, string[]>()
  for (const row of rows.value) {
    const names = groups.get(row.type) ?? []
    names.push(row.original)
    groups.set(row.type, names)
  }
  return groups
})
</script>

<template>
  <PageHeader class="asset-heading" :title="receipt.name" :parent="{ label: '资源包管理', to: packageListLocation(route.query) }">
    <template #actions><span class="version">v{{ receipt.version }}</span></template>
    <p v-if="manifest?.description">{{ manifest.description }}</p>
  </PageHeader>
  <div class="page-body list-scroll detail">
    <div class="detail-columns">
      <section class="contents" aria-label="导入资源">
        <header class="contents-head">
          <h2>导入资源</h2>
          <span class="muted" role="status">{{ onlyPending ? '待配置 ' + report.pending : '共 ' + rows.length }} 项</span>
          <button v-if="report.pending" class="pending-filter" type="button" aria-controls="imported-assets" :aria-pressed="onlyPending" @click="togglePending">
            <X v-if="onlyPending" :size="14" /><ListFilter v-else :size="14" />
            {{ onlyPending ? '显示全部 ' + rows.length + ' 项' : '仅看待配置 ' + report.pending }}
          </button>
        </header>
        <ul id="imported-assets" class="asset-list">
          <li v-for="row in visible" :key="row.id" class="asset-row" :data-kind="row.kind">
            <ResourceCardIcon :kind="row.kind" />
            <div class="asset-identity">
              <div class="asset-name">
                <strong>{{ row.name }}</strong><span v-if="row.reused" class="reuse">复用</span>
              </div>
              <div class="asset-meta">
                <span>{{ row.type }}</span>
                <template v-if="row.count">
                  <span aria-hidden="true">·</span>
                  <button type="button" class="reference-toggle" :aria-expanded="expanded.has(row.id)"
                    :aria-controls="'references-' + row.id" @click="toggleReferences(row.id)">
                    {{ row.group === 'agents' ? '引用 ' + row.count + ' 项' : '被 ' + row.count + ' 个助理引用' }}
                    <ChevronDown :size="13" />
                  </button>
                </template>
              </div>
              <div v-if="row.original !== row.name" class="muted">导入时为「{{ row.original }}」</div>
              <div v-if="row.pending.length" class="missing">
                <CircleAlert :size="14" /><span>{{ row.pending.join('、') }}</span>
              </div>
            </div>
            <span v-if="row.current" class="live-state" :data-state="row.current">{{ row.current }}</span>
            <RouterLink v-if="!row.deleted && admin.canVisitAdmin(assetMenu(row)) && (!row.pending.length || admin.isAdmin)" class="resource-link" :to="assetLocation(row, route.fullPath)"
              :aria-label="row.action + '：' + row.name">{{ row.action }}<ArrowUpRight :size="14" /></RouterLink>
            <section v-if="row.count" v-show="expanded.has(row.id)" :id="'references-' + row.id" class="references">
              <h3>{{ row.group === 'agents' ? '导入时引用的包内资源' : '导入时引用此资源的助理' }}</h3>
              <dl>
                <div v-for="[kind, names] in row.related" :key="kind">
                  <dt>{{ kind }}</dt><dd>{{ names.join('、') }}</dd>
                </div>
              </dl>
            </section>
          </li>
        </ul>
        <el-empty v-if="!rows.length" description="这条导入记录没有资源明细" :image-size="70" />
      </section>

      <aside class="import-info" aria-label="本次导入信息">
        <section>
          <h2>导入信息</h2>
          <dl class="facts">
            <div><dt>导入结果</dt><dd>新增 {{ rows.length - reused }} 项 · 复用 {{ reused }} 项</dd></div>
            <div><dt>资源归属</dt><dd>企业组织</dd></div>
            <div><dt>导入人</dt><dd>{{ receipt.actor }}</dd></div>
            <div><dt>导入时间</dt><dd><time :datetime="receipt.at">{{ timestamp.format(new Date(receipt.at)) }}</time></dd></div>
            <div><dt>导入来源</dt><dd>{{ receipt.source || '历史导入' }}</dd></div>
            <div><dt>包标识</dt><dd>{{ receipt.packageId }}</dd></div>
          </dl>
        </section>
        <section v-if="receipt.bindings?.length || receipt.connectors.length">
          <h2>导入时的外部绑定</h2>
          <dl class="bindings">
            <div v-for="entry in receipt.bindings" :key="entry.id">
              <dt>{{ entry.name }}<small>{{ pluginTypeLabel(entry.type) }} · {{ entry.owners.join('、') }}</small></dt>
              <dd :class="{ unbound: !entry.target }">{{ entry.target || (entry.type === '现场参数' ? '当时未填写' : '当时未绑定') }}</dd>
            </div>
            <div v-for="entry in receipt.connectors" :key="entry.id">
              <dt>{{ entry.name }}<small>连接器</small></dt><dd>{{ entry.reused ? '复用已有' : '导入时新建' }}</dd>
            </div>
          </dl>
        </section>
        <section class="history-actions" aria-label="导入资料">
          <button type="button" aria-haspopup="dialog" @click="panel = '原始清单'"><FileJson :size="16" />原始清单<ChevronRight :size="15" /></button>
          <button type="button" aria-haspopup="dialog" @click="panel = '导入执行记录'"><History :size="16" />导入执行记录<ChevronRight :size="15" /></button>
        </section>
      </aside>
    </div>
  </div>
  <el-dialog :model-value="!!panel" :title="panel" class="organization-dialog" append-to-body align-center
    width="min(600px, calc(100vw - 24px))" destroy-on-close @update:model-value="panel = undefined">
    <div class="import-record">
      <strong>{{ receipt.name }} · v{{ receipt.version }}</strong>
      <template v-if="panel === '原始清单'">
        <dl class="facts">
          <div v-for="[type, names] in originalGroups" :key="type"><dt>{{ type }}</dt><dd>{{ names.join('、') }}</dd></div>
        </dl>
        <details v-if="manifest">
          <summary>查看原始 JSON</summary>
          <pre>{{ JSON.stringify(manifest, null, 2) }}</pre>
        </details>
        <p v-else>历史清单无法解析，请核对原交付文件。</p>
      </template>
      <template v-else-if="panel === '导入执行记录'">
        <p>{{ receipt.actor }} · {{ timestamp.format(new Date(receipt.at)) }}</p>
        <p v-if="receipt.editor">导入时指定的编辑者 · {{ receipt.editor }}</p>
        <ol v-if="receipt.events?.length">
          <li v-for="event in receipt.events" :key="event.label">
            <CircleCheck :size="17" />{{ event.label }}
            <time :datetime="event.at">{{ clock.format(new Date(event.at)) }}</time>
          </li>
        </ol>
        <p v-else>本次导入未记录分步执行时间。</p>
      </template>
    </div>
    <template #footer><el-button @click="panel = undefined">关闭</el-button></template>
  </el-dialog>
</template>

<style scoped>
.asset-heading :deep(.page-toolbar-controls) { margin-inline-start: 0; }
.asset-heading p { margin: 0; padding: 0 var(--page-control-inline) 8px; font-size: 14px; color: var(--text-secondary); line-height: 1.65; overflow-wrap: anywhere; }
.version, .reuse { font-size: 12px; padding: 2px 8px; border-radius: 5px; background: var(--surface-hover); color: var(--text-secondary); overflow-wrap: anywhere; }
.version { border-radius: var(--radius-pill); }
.detail, .import-record { line-height: 1.6; font-size: 13px; color: var(--text); overflow-wrap: anywhere; }
.detail-columns {
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(244px, 29%); align-items: start;
  gap: 24px; padding-top: 18px; border-top: 1px solid var(--line);
}
.contents { min-width: 0; container-type: inline-size; }
.contents-head, .asset-name, .asset-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; }
.contents-head { position: sticky; top: calc(-1 * var(--page-body-start)); background: var(--surface); padding-block: 4px 9px; z-index: 1; }
h2 { font-size: 15px; font-weight: 600; margin: 0; }
button { display: inline-flex; align-items: center; border: none; background: transparent; padding: 0; font: inherit; color: inherit; cursor: pointer; }
.pending-filter {
  gap: 5px; margin-inline-start: auto; font-size: 12px; border-radius: 6px; padding: 4px 9px;
  background: #fff5e4; color: #92510e; border: 1px solid transparent;
}
.pending-filter:is(:hover, [aria-pressed=true]) { border-color: #dda85a; }
.asset-list, .import-record ol { padding: 0; margin: 0; list-style: none; }
.asset-row {
  display: grid; grid-template-columns: 34px minmax(0, 1fr) 72px 82px; align-items: center; gap: 10px;
  padding: 14px 0; border-bottom: 1px solid var(--line); --card-ink: #526891; --card-tint: #edf0f6;
}
.asset-row:last-child { border-bottom: 0; }
.asset-row[data-kind="助理"] { --card-ink: #57599a; --card-tint: #efeff7; }
.asset-row[data-kind="技能"] { --card-ink: #715d93; --card-tint: #f2eff5; }
.asset-row[data-kind="知识"] { --card-ink: #41765f; --card-tint: #edf3f0; }
.asset-row[data-kind="MCP"] { --card-ink: #367975; --card-tint: #ecf3f2; }
.asset-row .resource-card-icon { width: 34px; height: 34px; align-self: start; margin-top: 3px; }
.asset-row :deep(.resource-card-icon svg) { width: 20px; height: 20px; }
.asset-name strong { font-size: 14px; font-weight: 600; }
.reuse { padding: 0 6px; }
.muted, .asset-meta, .live-state, dt, .import-record time { color: var(--text-secondary); }
.muted, .asset-meta, .live-state, .missing, .references { font-size: 12px; }
.asset-meta { gap: 0 5px; margin-top: 1px; }
.reference-toggle { gap: 4px; }
.reference-toggle:hover, .reference-toggle[aria-expanded=true], .resource-link, .history-actions button:hover { color: var(--accent); }
.reference-toggle[aria-expanded=true] svg { transform: rotate(180deg); }
.missing { display: flex; align-items: baseline; gap: 5px; margin-top: 4px; color: #92510e; }
.missing svg { flex: none; align-self: start; margin-top: 2px; }
.live-state, .resource-link { display: inline-flex; align-items: center; gap: 6px; }
.live-state::before { content: ''; background: currentColor; width: 6px; height: 6px; flex: none; border-radius: 50%; opacity: .72; }
.live-state[data-state="待配置"] { color: #92510e; }
.live-state:is([data-state="已删除"],[data-state="异常"]) { color: #b53434; }
.resource-link { grid-column: 4; justify-self: end; padding-block: 6px; color: var(--accent); gap: 3px; white-space: nowrap; }
.resource-link:hover { text-decoration: underline; }
.references { grid-column: 2 / -1; background: var(--admin-panel-tint); padding: 10px 14px; border-radius: 8px; }
.references h3 { margin: 0 0 5px; font-size: 12px; font-weight: 600; }
dl, dd { margin: 0; }
.references dl, .facts, .bindings { display: grid; gap: 4px; }
.references dl > div, .facts > div { display: grid; grid-template-columns: 4em minmax(0, 1fr); gap: 12px; }
.import-info { padding-inline-start: 19px; border-inline-start: 1px solid var(--line); min-width: 0; }
.import-info section + section { margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--line); }
.facts, .bindings { margin-top: 12px; gap: 10px; }
.facts time, .import-record time { font-variant-numeric: tabular-nums; }
.bindings > div { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.bindings dt { color: var(--text); min-width: 0; }
.bindings dd { color: var(--text-secondary); max-width: 49%; flex-shrink: 0; text-align: right; }
.bindings small { font-size: 12px; display: block; color: var(--text-secondary); }
.bindings .unbound { color: #92510e; }
.import-info .history-actions { padding-top: 9px; }
.history-actions button { width: 100%; padding: 9px 0; gap: 9px; color: var(--text-secondary); }
.history-actions svg:last-child { margin-inline-start: auto; }
.import-record strong { font-size: 15px; }
.import-record p { margin: 6px 0 12px; color: var(--text-secondary); }
.import-record li { display: flex; gap: 8px; align-items: center; padding: 10px 0; border-top: 1px solid var(--line); }
.import-record li svg { color: #157558; }
.import-record time { margin-inline-start: auto; }
.import-record details { margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--line); }
.import-record summary { cursor: pointer; color: var(--accent); }
.import-record pre { margin: 10px 0 0; font-size: 12px; white-space: pre-wrap; padding: 12px; background: var(--el-fill-color-light); border-radius: 8px; }
@container (max-width: 810px) {
  .detail-columns { grid-template-columns: minmax(0, 1fr); gap: 12px; padding-top: 12px; }
  .import-info { padding: 16px 0; border-inline-start: none; border-top: 1px solid var(--line); }
}
@container (max-width: 465px) {
  .asset-row { grid-template-columns: 32px minmax(0, 1fr) auto; gap: 4px 8px; }
  .asset-row .resource-card-icon { width: 32px; height: 32px; }
  .live-state { grid-row: 2; grid-column: 2; }
  .resource-link { grid-column: 3; grid-row: 1 / 3; }
  .references { grid-column: 1 / -1; margin-top: 5px; }
}
</style>
