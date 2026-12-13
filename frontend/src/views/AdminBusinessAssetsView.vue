<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElPagination } from 'element-plus'
import { Archive, ChevronRight, Clock3, FileArchive, FolderArchive, Search, Upload } from 'lucide-vue-next'
import PageHeader from '@/components/PageHeader.vue'
import AdminAssetImportDialog from '@/components/AdminAssetImportDialog.vue'
import AdminAssetPackageDetail from '@/components/AdminAssetPackageDetail.vue'
import { packageListLocation } from '@/assetImportDetail'
import AdminViewSwitch from '@/components/AdminViewSwitch.vue'
import AssistantCard from '@/components/AssistantCard.vue'
import { useAdminListQuery } from '@/adminListQuery'
import { groups, packageItems, resourceTypes, type BusinessAssetImport, type BusinessAssetPackage } from '@/businessAssetPackage'
import { executionSteps, useBusinessAssetImportsStore } from '@/stores/businessAssetImports'
import { usePlatformStore } from '@/stores/platform'

const platform = usePlatformStore()
const registry = useBusinessAssetImportsStore()
const route = useRoute()
const router = useRouter()
const dialog = ref<InstanceType<typeof AdminAssetImportDialog>>()
const { field } = useAdminListQuery()
const keyword = field('q')
const status = field('status')
const display = computed({
  get: () => route.query.view === 'list' ? 'list' : 'cards',
  set: (view: string) => {
    void router.replace({ query: { ...route.query, view: view === 'list' ? 'list' : undefined } })
  },
})
const importStatuses = ['待确认', '导入中', '导入成功', '导入失败']
const formatDate = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Shanghai', hourCycle: 'h23' })
const date = (value: string) => formatDate.format(new Date(value))
function composition(record: BusinessAssetImport | BusinessAssetPackage) {
  const counts: { type: string; count: number }[] = []
  for (const key of groups) {
    const count = record[key]?.length
    if (count) counts.push({ type: resourceTypes[key], count })
  }
  if ('packageId' in record && record.tools.length) counts.push({ type: '工具', count: record.tools.length })
  return counts
}
const rows = computed(() => [
  ...registry.mine.map(task => ({ ...task, name: task.pack.name, version: task.pack.version, packageId: task.pack.id,
    resources: composition(task.pack), names: packageItems(task.pack).map(item => item.name), pending: 0 })),
  ...platform.businessAssetImports.map(receipt => {
    const { assets, pending } = registry.summary(receipt)
    return { ...receipt, status: '导入成功' as const, progress: executionSteps.length, resources: composition(receipt),
      names: assets.flatMap(item => [item.original, item.name]), pending }
  }),
].sort((a, b) => b.at.localeCompare(a.at)))
const filtered = computed(() => {
  const term = keyword.value.trim().toLowerCase()
  return rows.value.filter(row => (!status.value || row.status === status.value)
    && [row.name, row.packageId, row.version, ...row.names].some(item => item.toLowerCase().includes(term)))
})
const pageSize = 20
const page = computed(() => Math.min(Math.max(1, parseInt(String(route.query.page)) || 1), Math.max(1, Math.ceil(filtered.value.length / pageSize))))
const visible = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const receipt = computed(() => platform.businessAssetImports.find(item => item.id === route.params.id))
const listLocation = computed(() => packageListLocation(route.query))
function detailLocation(id: string) {
  return { ...listLocation.value, params: { id } }
}
function detail(id: string) {
  void router.push(detailLocation(id))
}
function showLatestImports() {
  void router.replace({ name: 'admin-business-assets', params: { id: '' }, query: { view: route.query.view } })
}
const actions = { 待确认: '继续导入', 导入中: '查看进度', 导入成功: '查看详情', 导入失败: '查看原因' }
const tones = { 待确认: 'warning', 导入中: 'primary', 导入成功: 'success', 导入失败: 'danger' } as const
</script>

<template>
  <section class="page-surface page-with-control-inset list-page packages" aria-label="资产包管理">
    <template v-if="!route.params.id">
      <PageHeader title="资产包管理">
        <template #actions><el-button type="primary" :icon="Upload" @click="dialog?.start()">导入资产</el-button></template>
        <div class="page-toolbar page-tab-toolbar admin-list-toolbar">
          <el-input v-model="keyword" class="filter-field admin-list-search" :prefix-icon="Search" aria-label="搜索资产包" placeholder="搜索包名称、标识或资源" clearable />
          <el-select v-model="status" class="filter-field admin-list-select" placeholder="导入状态"
            aria-label="导入状态筛选" clearable :value-on-clear="''">
            <el-option v-for="item in importStatuses" :key="item" :label="item" :value="item" />
          </el-select>
          <span class="admin-list-count" role="status">{{ filtered.length }} 个资产包</span>
          <AdminViewSwitch v-model="display" />
        </div>
        <el-alert v-if="registry.storageError" title="任务暂存失败，请在离开前核对导入结果。" :closable="false" type="warning" />
      </PageHeader>
      <div v-if="visible.length" class="page-body list-column">
        <div v-if="display === 'list'" class="package-row list-head"><span>资产包名称</span><span>包含资源</span><span>导入状态</span><span>时间 / 操作人</span><span>操作</span></div>
        <div v-if="display === 'cards'" class="list-scroll admin-resource-grid">
          <AssistantCard v-for="row in visible" :key="row.id" class="package-card" :name="row.name"
            :icon-component="FolderArchive" data-resource-kind="资产包"
            :detail="row.status === '导入成功' ? detailLocation(row.id) : undefined"
            :opens-dialog="row.status !== '导入成功'" @open="dialog?.start(row.id)">
            <template #subtitle>
              <small class="package-version" :title="row.packageId">v{{ row.version }} · {{ row.packageId }}</small>
            </template>
            <template #content>
              <div class="resource-counts">
                <span v-for="item in row.resources" :key="item.type" :data-type="item.type">
                  {{ item.type }} <strong>{{ item.count }}</strong>
                </span>
              </div>
              <el-progress v-if="row.status === '导入中'" :percentage="Math.round(row.progress / executionSteps.length * 100)"
                :stroke-width="4" :show-text="false" />
            </template>
            <template #metadata>
              <time class="imported-at" :datetime="row.at"><Clock3 :size="13" aria-hidden="true" />{{ date(row.at) }}</time>
              <span>{{ row.actor }}</span>
              <button v-if="row.status !== '导入成功' || row.pending" type="button" class="card-progress" :data-state="row.status"
                aria-haspopup="dialog" :title="row.pending ? '查看待配置资源' : actions[row.status]" @click="dialog?.start(row.id)">
                {{ row.pending ? row.pending + ' 项待配置' : row.status }}
                <template v-if="row.status === '导入中'">{{ Math.round(row.progress / executionSteps.length * 100) }}%</template>
              </button>
            </template>
          </AssistantCard>
        </div>
        <div v-else class="list-scroll">
          <article v-for="row in visible" :key="row.id" class="package-entry package-row" :aria-label="row.name">
            <button type="button" class="identity" @click="row.status === '导入成功' ? detail(row.id) : dialog?.start(row.id)">
              <span class="package-icon"><FileArchive :size="19" /></span>
              <span class="package-name"><strong :title="row.name">{{ row.name }}</strong><small :title="row.packageId">v{{ row.version }} · {{ row.packageId }}</small></span>
            </button>
            <span class="resources">{{ row.resources.map(item => item.count + ' ' + item.type).join(' · ') }}</span>
            <button class="progress" type="button" :title="row.status === '导入成功' ? '查看导入结果' : actions[row.status]" @click="dialog?.start(row.id)">
              <el-tag size="small" :type="tones[row.status]" effect="light">{{ row.status }}</el-tag>
              <el-progress v-if="row.status === '导入中'" :percentage="Math.round(row.progress / executionSteps.length * 100)" :stroke-width="4" />
              <small v-else-if="row.pending" class="pending">{{ row.pending }} 项待配置</small>
            </button>
            <span class="time"><time :datetime="row.at">{{ date(row.at) }}</time> <small>{{ row.actor }}</small></span>
            <button type="button" class="action" @click="row.status === '导入成功' ? detail(row.id) : dialog?.start(row.id)">
              {{ actions[row.status] }}<ChevronRight :size="14" />
            </button>
          </article>
        </div>
        <ElPagination v-if="filtered.length > pageSize" :current-page="page" :page-size="pageSize" :total="filtered.length"
          layout="total, prev, pager, next" @update:current-page="router.replace({ query: { ...route.query, page: $event } })" />
      </div>
      <div v-else class="page-body list-scroll blank">
        <span class="package-icon"><Archive :size="26" /></span>
        <h2>{{ rows.length ? '没有符合条件的资产包' : '暂无导入记录' }}</h2>
        <p>{{ rows.length ? '请调整搜索关键词或导入状态。' : '批量导入助理、模型、技能、MCP 和知识库，自动恢复包内引用。' }}</p>
      </div>
    </template>
    <AdminAssetPackageDetail v-else-if="receipt" :key="receipt.id" :receipt="receipt" />
    <template v-else>
      <PageHeader title="未找到资产包" :parent="{ label: '资产包管理', to: listLocation }" />
      <el-empty description="当前组织没有该导入记录" />
    </template>
    <AdminAssetImportDialog ref="dialog" @started="showLatestImports" @detail="detail" />
  </section>
</template>

<style scoped>
.packages { font-size: 13px; }
.admin-list-count + .admin-view-switch { margin-inline-start: 0; }
.package-row { display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(0, 1.1fr) 120px 140px 78px; align-items: center; gap: 16px; padding: 15px 12px; overflow-wrap: anywhere; border-bottom: 1px solid var(--el-border-color-lighter); line-height: 1.6; }
.package-row.list-head { color: var(--text-secondary); background: var(--el-fill-color-extra-light); padding-block: 10px; font-size: 12px; }
.package-row.package-entry:hover { background: var(--el-fill-color-extra-light); }
.package-row > :last-child { justify-self: end; }
.package-entry button { font: inherit; color: inherit; cursor: pointer; background: transparent; padding: 0; border: 0; text-align: left; overflow-wrap: anywhere; }
.identity, .action, h2 { display: flex; gap: 10px; align-items: center; }
.package-entry .action { color: var(--accent); gap: 2px; white-space: nowrap; }
.identity:hover strong { color: var(--accent); }
.package-icon { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 9px; color: var(--accent); background: var(--el-color-primary-light-9); flex: none; }
.packages small { display: block; color: var(--text-secondary); font-size: 12px; line-height: 1.65; font-weight: 400; }
.packages .pending { color: #996013; }
.progress :deep(.el-progress) { margin-top: 6px; width: 112px; }
.progress :deep(.el-progress__text) { min-width: 30px; font-size: 12px !important; margin-left: 6px; }
.package-version { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.resource-counts { display: flex; flex-wrap: wrap; gap: 6px; padding: 6px 0; }
.resource-counts span {
  display: inline-flex; align-items: baseline; gap: 5px; padding: 2px 7px; border-radius: 5px;
  font-size: 12px; line-height: 18px; color: #51677e; background: #eef0f3;
}
.resource-counts strong { font-weight: 600; font-variant-numeric: tabular-nums; }
.resource-counts [data-type="助理"] { color: #57599a; background: #efeff7; }
.resource-counts [data-type="技能"] { color: #715d93; background: #f2eff5; }
.resource-counts [data-type="模型"] { color: #46689e; background: #ecf0f7; }
.resource-counts [data-type="MCP"] { color: #367975; background: #ecf3f2; }
.resource-counts [data-type="知识库"] { color: #41765f; background: #edf3f0; }
.imported-at, .card-progress { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
.card-progress {
  position: relative; z-index: 1; margin-inline-start: auto; padding: 0; border: 0;
  color: #996013; background: transparent; font: inherit;
}
.card-progress::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.card-progress[data-state="导入中"] { color: var(--accent); }
.card-progress[data-state="导入失败"] { color: #b53434; }
.card-progress:hover { text-decoration: underline; }
.blank { text-align: center; padding-top: min(16vh, 130px); }
.blank .package-icon { margin: 0 auto 16px; width: 56px; height: 56px; }
.blank h2 { font-size: 15px; justify-content: center; margin: 0; }
.blank p { color: var(--text-secondary); margin: 8px 0 18px; line-height: 1.6; }
@container (max-width: 855px) {
  .package-row.list-head { display: none; }
  .package-row.package-entry { grid-template-columns: minmax(0, 1fr) auto; padding: 14px 0; gap: 8px; }
  .package-row .identity { grid-column: 1 / -1; }
  .package-row .time small { display: inline; }
  .package-row .progress { justify-self: end; }
}
@container (max-width: 610px) {
  .admin-list-toolbar > .admin-list-search { flex: 1 1 calc(100% - 92px); }
  .admin-list-toolbar > .admin-list-select, .admin-list-count { order: 1; }
  .admin-list-toolbar > .admin-list-select { flex: 0 1 128px; }
}
</style>
