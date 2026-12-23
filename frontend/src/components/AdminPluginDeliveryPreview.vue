<script setup lang="ts">
import { pluginTypeLabel } from '@/extensionCatalog'
import { computed } from 'vue'
import { CircleAlert, Info } from 'lucide-vue-next'
import type { usePluginPackageImportsStore } from '@/stores/pluginPackageImports'

type DeliveryPlan = ReturnType<ReturnType<typeof usePluginPackageImportsStore>['planDelivery']>
const props = defineProps<{ plan: DeliveryPlan }>()
defineEmits<{ upgrade: [id: string, selected: boolean] }>()

const existing = computed(() => props.plan.rows.length - props.plan.newIds.length)
const installed = computed(() => props.plan.rows.filter(row => row.currentStatus === '已安装').length)
const pending = computed(() => props.plan.rows.filter(row => row.currentStatus === '待安装').length)
const abnormal = computed(() => props.plan.rows.filter(row => row.currentStatus === '异常').length)
const placement = computed(() => {
  const { name, newIds, rows } = props.plan
  const added = newIds.length
  const waiting = rows.filter(row => row.action === '待安装').length
  const retained = installed.value === existing.value ? `${existing.value} 个插件已安装` : `已有 ${existing.value} 个插件`
  if (!added) return `${retained}，均保留在原位置，不会新建插件包。`
  return `${retained}，将保留在原位置。本次将在「${name}」中新增 ${added} 个插件${waiting ? `，其中 ${waiting} 个待安装` : ''}。`
})
</script>

<template>
  <section class="preflight" aria-label="插件包导入预检">
    <header>
      <strong>导入预检</strong>
      <div class="counts" role="status">
        <span>共 {{ plan.rows.length }} 个插件</span>
        <span>新增 {{ plan.newIds.length }} 个</span>
        <span>已安装 {{ installed }} 个</span>
        <span v-if="pending">已有待安装 {{ pending }} 个</span>
        <span v-if="abnormal">异常 {{ abnormal }} 个</span>
      </div>
    </header>
    <div class="table-scroll">
      <table aria-label="插件版本和处理方式">
        <thead>
          <tr><th>插件名称</th><th>当前版本</th><th>导入版本</th><th>处理方式</th></tr>
        </thead>
        <tbody v-for="row in plan.rows" :key="row.pack.id">
          <tr :class="{ 'with-note': row.reason }">
            <th scope="row">
              {{ row.pack.name }}
              <small v-if="row.current" class="location">{{ row.currentGroup ? '所属插件包 · ' + row.currentGroup : '独立插件 · 未分组' }}</small>
              <small v-else>{{ pluginTypeLabel(row.pack.features[0]?.type ?? '') }}</small>
            </th>
            <td>
              {{ row.current ? 'v' + row.current.version : '—' }}
              <small v-if="row.currentStatus && row.currentStatus !== '已安装'">{{ row.currentStatus }}</small>
            </td>
            <td>
              v{{ row.pack.version }}
              <small v-if="row.relation === '可升级'" class="available">可升级</small>
              <small v-else-if="row.relation === '当前版本更高'">当前版本更高</small>
              <small v-else-if="row.relation === '升级受限' || row.relation === '需配套升级'" class="warning">{{ row.relation }}</small>
            </td>
            <td>
              <el-select v-if="row.canUpgrade || row.selected || row.relation === '需配套升级'" :model-value="row.selected"
                :aria-label="row.pack.name + '的处理方式'" @change="$emit('upgrade', row.pack.id, $event)">
                <el-option :value="false" label="保留当前版本" />
                <el-option :value="true" :label="'升级至 v' + row.pack.version" />
              </el-select>
              <span v-else :class="{ warning: row.reason }">{{ row.action }}</span>
            </td>
          </tr>
          <tr v-if="row.reason" class="note">
            <td colspan="4">
              <div :class="{ warning: !row.current?.pendingInstallation }">
                <CircleAlert :size="14" />
                <span>{{ row.reason }}<template v-if="row.relation === '需配套升级'">。请同时选择升级包内相关插件。</template></span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="existing" class="placement" role="status"><Info :size="15" /><span>{{ placement }}</span></p>
  </section>
</template>

<style scoped>
.preflight { container-type: inline-size; font-size: 13px; line-height: 1.5; }
header, .counts { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 12px; }
header { margin-bottom: 10px; }
header strong { color: var(--text); font-size: 14px; }
.counts { gap: 5px 0; color: var(--text-secondary); }
.counts span { line-height: 1.15; }
.counts span + span { margin-left: 10px; padding-left: 10px; border-left: 1px solid var(--line-strong); }
.table-scroll { max-height: min(45dvh, 410px); overflow: auto; border: 1px solid var(--line); border-radius: 10px; }
table { width: 100%; border-spacing: 0; table-layout: fixed; text-align: left; font-variant-numeric: tabular-nums; }
td, th { padding: 10px 14px; vertical-align: middle; overflow-wrap: anywhere; }
thead th { position: sticky; top: 0; z-index: 1; padding-block: 9px; background: var(--surface-muted); font-weight: 600; }
thead th:is(:nth-child(2), :nth-child(3)) { width: 18%; }
thead th:last-child { width: 192px; }
tbody th { font-weight: 550; color: var(--text); }
tbody th, tbody tr:first-child td { border-top: 1px solid var(--line); }
small { display: block; color: var(--muted); font-size: 12px; font-weight: 400; }
.placement { display: flex; align-items: start; gap: 7px; margin: 10px 0 0; padding: 9px 12px; border-radius: 8px; background: var(--admin-panel-tint); color: var(--text-secondary); }
.placement svg { flex: none; margin-top: 2px; color: var(--muted); }
.available { color: var(--el-color-success-dark-2); }
.warning { color: #92500a; }
.with-note > * { padding-bottom: 5px; }
.note td { padding-top: 0; font-size: 12px; }
.note div { display: flex; align-items: start; gap: 6px; }
.note svg { flex: none; margin-top: 2px; }
@container (max-width: 570px) {
  header { display: grid; }
  .counts { font-size: 12px; }
  .counts span + span { margin-left: 6px; padding-left: 6px; }
  td, th { padding-inline: 8px; }
  thead th:last-child { width: 146px; }
}
@container (max-width: 455px) {
  thead { display: none; }
  table, tbody, tr, td, th { display: block; }
  tbody + tbody { border-top: 1px solid var(--line); }
  tbody tr:first-child { display: grid; grid-template-columns: 1fr 1fr; padding: 10px; gap: 6px 12px; }
  tbody th, tbody tr:first-child td { padding: 0; border: 0; }
  tbody th, tbody td:last-child { grid-column: 1 / -1; }
  small:not(.location) { display: inline; margin-left: 5px; }
  td:nth-child(2)::before, td:nth-child(3)::before, td:nth-child(4)::before { color: var(--muted); font-size: 12px; }
  td:nth-child(2)::before { content: '当前版本'; display: block; }
  td:nth-child(3)::before { content: '导入版本'; display: block; }
  td:nth-child(4)::before { content: '处理方式'; }
  td:nth-child(4) { display: flex; gap: 8px; align-items: center; }
  .el-select { flex: 1; min-width: 0; }
}
</style>
