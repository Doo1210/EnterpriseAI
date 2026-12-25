<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  ArrowLeftRight, ArrowRight, Bug, ChevronDown, ChevronRight, CircleAlert, CodeXml, Download,
  FileSpreadsheet, GitCompareArrows, Minus, Pencil, Plus, RefreshCw, Search, Square,
} from 'lucide-vue-next'
import { ElMessage } from 'element-plus'
import PageHeader from '@/components/PageHeader.vue'
import FilterTabs from '@/components/FilterTabs.vue'
import PluginDebugPanel from '@/components/PluginDebugPanel.vue'
import { projectLink } from '@/pluginProjects'
import {
  clearResult, files, runComparison, startDebug, type Difference, type PreviewSession,
} from '@/stores/bomPreview'

const props = defineProps<{ runtime: PreviewSession; projectId: string; version: string }>()
const session = props.runtime
const view = computed(() => session.display)
const counts = computed(() => (['新增', '修改', '删除'] as const).map(type =>
  ({ type, count: session.result?.filter(row => row.type === type).length ?? 0 })))
const sides = [{ key: 'base', title: '基准清单' }, { key: 'target', title: '对比清单' }] as const
const markers = { 修改: Pencil, 新增: Plus, 删除: Minus }
const detail = ref<Difference>()
const queryResults = computed(() => {
  const query = session.query.trim().toLowerCase()
  return (session.result || []).filter(row => [row.code, row.name].some(field => field.toLowerCase().includes(query)))
})
const filters = computed(() => (['全部', '修改', '新增', '删除'] as const).map(value => ({
  value, label: `${value} ${queryResults.value.filter(row => value === '全部' || row.type === value).length}`,
})))
const visible = computed(() => queryResults.value.filter(row => session.filter === '全部' || row.type === session.filter))
function choose(key: 'base' | 'target', index: number) {
  if (index === session[key]) return
  session[key] = index
  clearResult(session)
}
function swap() {
  const original = session.base
  session.base = session.target
  session.target = original
  if (session.result) runComparison(session)
  else clearResult(session)
}
function reload() {
  startDebug(session, true)
  ElMessage.success('已重新加载，当前对比结果已保留')
}
function toggleDebug() {
  if (session.debugging) {
    session.debugging = false
    session.panel = 'open'
  } else startDebug(session)
}
function exportDiff() {
  const rows = [
    ['变更类型', '物料编码', '物料名称', '变更项', files[session.base].name, files[session.target].name],
    ...visible.value.map(r => [r.type, r.code, r.name, r.field, r.from, r.to]),
  ]
  const url = URL.createObjectURL(new Blob(['\ufeff', rows.map(row => row.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = '主轴总成_BOM差异.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
</script>

<template>
  <section class="page page-surface page-with-control-inset bom" :class="{ compact: view.compact }">
    <PageHeader :title="view.title">
      <template #after-title>
        <span class="preview-label">{{ version }}</span>
      </template>
      <template #actions>
        <span v-if="session.debugging" class="running">调试中</span>
        <button v-if="session.debugging" class="action" @click="reload"><RefreshCw :size="15" />重新加载</button>
        <button class="action" @click="toggleDebug">
          <Square v-if="session.debugging" class="stop" :size="13" fill="currentColor" />
          <Bug v-else :size="15" />{{ session.debugging ? '停止调试' : '开始调试' }}
        </button>
        <RouterLink :to="projectLink(projectId)" class="action back"><CodeXml :size="16" />返回开发区</RouterLink>
      </template>
    </PageHeader>

    <div v-if="!session.debugging || session.panel !== 'full'" class="page-body compare-body">
      <div class="sources">
        <template v-for="(side, i) in sides" :key="side.key">
          <button v-if="i" class="icon-button swap" aria-label="交换两份清单" title="交换两份清单" @click="swap">
            <ArrowLeftRight :size="17" />
          </button>
          <el-dropdown trigger="click" placement="bottom-start" @command="(id: number) => choose(side.key, id)">
            <button class="file" :aria-label="side.title + ' ' + files[session[side.key]].name">
              <span class="file-icon"><FileSpreadsheet :size="22" :stroke-width="1.7" /></span>
              <span class="filename">
                <small>{{ side.title }} · {{ files[session[side.key]].count }} 项物料</small>
                <b>{{ files[session[side.key]].name }}</b>
              </span>
              <ChevronDown :size="16" />
            </button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-for="(file, id) in files" :key="id" :command="id"
                  :disabled="session[sides[1 - i].key] === id">
                  <span :class="{ chosen: id === session[side.key] }">{{ file.name }}</span>
                  <span v-if="file.invalid" class="sample-warning">缺少物料编码</span>
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </template>
        <button class="theme-primary compare" @click="runComparison(session)"><GitCompareArrows :size="16" />{{ view.compareLabel }}</button>
      </div>

      <template v-if="session.result">
        <div v-if="view.summary" class="summary">
          <strong>共 {{ session.result.length }} 项差异</strong>
          <div class="distribution" aria-hidden="true">
            <span v-for="item in counts" :key="item.type" :data-kind="item.type" :style="{ flex: item.count }" />
          </div>
          <span v-for="item in counts" :key="item.type" class="stat"><i :data-kind="item.type" />{{ item.type }} <b>{{ item.count }}</b></span>
        </div>
        <div class="tools">
          <h2>差异明细</h2>
          <FilterTabs v-model="session.filter" :options="filters" label="变更类型" />
          <el-input v-model="session.query" class="search" :prefix-icon="Search" clearable aria-label="搜索物料"
            placeholder="搜索物料编码或名称" />
          <button v-if="view.allowExport" class="action export" :disabled="!visible.length" title="导出当前筛选结果" aria-label="导出差异" @click="exportDiff">
            <Download :size="15" /><span>导出差异</span>
          </button>
        </div>
        <div v-if="visible.length" class="table-wrap">
          <table aria-label="BOM 差异明细">
            <thead>
              <tr><th>变更类型</th><th>物料编码</th><th>物料名称</th><th>变更项</th><th>基准值</th><th></th><th>对比值</th><th></th></tr>
            </thead>
            <tbody>
              <tr v-for="row in visible" :key="row.code" :data-change="row.type" @click="detail = row">
                <td><span class="change"><component :is="markers[row.type]" :size="12" />{{ row.type }}</span></td>
                <td class="code">{{ row.code }}</td>
                <td class="part">{{ row.name }}</td>
                <td class="field">{{ row.field }}</td>
                <td class="value"><span :class="{ old: row.from }">{{ row.from || '—' }}</span></td>
                <td class="arrow"><ArrowRight :size="15" /></td>
                <td class="value"><span :class="{ new: row.to }">{{ row.to || '—' }}</span></td>
                <td><button class="icon-button" :aria-label="'查看' + row.name + '差异'"><ChevronRight :size="16" /></button></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-else class="empty">{{ session.result.length ? '没有符合条件的物料' : '两份清单一致，未发现差异' }}</div>
      </template>
      <div v-else-if="session.error" class="empty failed" role="alert"><CircleAlert :size="21" />{{ session.error }}</div>
      <div v-else class="empty"><GitCompareArrows :size="26" />清单已更换，点击「开始对比」查看差异。</div>
    </div>

    <PluginDebugPanel v-if="session.debugging" :session="session" />
    <el-dialog :model-value="!!detail" title="物料差异" append-to-body width="min(440px, 94vw)" @close="detail = undefined">
      <template v-if="detail">
        <strong>{{ detail.name }} · {{ detail.code }}</strong>
        <p>{{ detail.type }}物料{{ detail.type === '修改' ? '的' + detail.field : '' }}</p>
        <div v-for="side in sides" :key="side.key" class="detail-line">
          <span>{{ files[session[side.key]].name }}</span>
          <b>{{ (side.key === 'base' ? detail.from : detail.to) || '无此物料' }}</b>
        </div>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped src="./bomPreview.css"></style>
