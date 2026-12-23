<script setup lang="ts">
import { pluginTypeLabel } from '@/extensionCatalog'
import { useListPaging } from '@/useListPaging'
import ListPagination from '@/components/ListPagination.vue'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowDown, ArrowUp, ArrowUpDown, Ellipsis, Info, MoveRight, Package, Trash2, Upload, type LucideIcon } from 'lucide-vue-next'
import { useAdminListQuery } from '@/adminListQuery'
import { groupPath, type PluginGroup, type pluginStatus } from '@/pluginDirectory'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import type { AdminPlugin } from '@/stores/organizationAdminData'
import { usePlatformStore } from '@/stores/platform'
import { usePluginPackageImportsStore } from '@/stores/pluginPackageImports'
import AdminPluginGroupMenu from './AdminPluginGroupMenu.vue'
import AssistantCard from './AssistantCard.vue'

interface PluginCard {
  item: AdminPlugin
  icon: LucideIcon
  type?: string
  status: ReturnType<typeof pluginStatus>
  included: { name: string }[]
}

const props = defineProps<{ cards: PluginCard[]; parentId: string; query: string; status: string; feature: string;
  flat: boolean; list: boolean }>()
defineEmits<{ upgrade: [item: AdminPlugin]; remove: [item: AdminPlugin] }>()
const admin = useOrganizationAdminStore()
const platform = usePlatformStore()
const imports = usePluginPackageImportsStore()
const route = useRoute()
const router = useRouter()
const sort = useAdminListQuery().field('sort')
const groups = computed(() => platform.pluginDirectory.groups)
const locations = computed(() => new Map(groups.value.flatMap(group => group.pluginIds.map(id => [id, group.id] as const))))
const groupLabel = (id: string) => groupPath(groups.value, id).map(item => item.name).join(' / ') || '未分组'
const keyword = computed(() => props.query.trim().toLowerCase())
const filtersActive = computed(() => Boolean(props.flat || keyword.value || props.status || props.feature))
const searchAcrossGroups = computed(() => !props.parentId && filtersActive.value)
const groupLink = (id: string) => ({ name: 'admin-plugins', params: { id: '' }, query: { project: id || undefined,
  view: route.query.view, sort: route.query.sort,
  origin: searchAcrossGroups.value ? JSON.stringify([props.query, props.status, props.feature, props.flat]) : route.query.origin } })
const pluginLink = (id: string) => ({ name: 'admin-plugins', params: { id }, query: route.query })
const visibleGroups = computed(() => {
  if (props.flat || props.status || props.feature || (props.parentId && keyword.value)) return []
  const cards = new Map(props.cards.map(card => [card.item.id, card]))
  return groups.value.filter(group => keyword.value ? group.name.toLowerCase().includes(keyword.value)
    : group.parentId === props.parentId).map(group => {
    const subgroups = groups.value.filter(child => child.parentId === group.id)
    const memberIds = groups.value.filter(item => groupPath(groups.value, item.id).includes(group))
      .flatMap(item => item.pluginIds).filter(id => cards.has(id))
    return { group, memberIds, total: memberIds.length, children: subgroups.length,
      pending: memberIds.filter(id => cards.get(id)?.status === '待安装').length,
      errors: memberIds.filter(id => cards.get(id)?.status === '异常').length }
  })
})
const groupedPluginIds = computed(() => new Set(visibleGroups.value.flatMap(row => row.memberIds)))
const visibleCards = computed(() => props.cards.filter(card => {
  if (!searchAcrossGroups.value && (locations.value.get(card.item.id) ?? '') !== props.parentId) return false
  if (props.feature && card.type !== props.feature || props.status && card.status !== props.status) return false
  return !keyword.value || [card.item.id, card.item.name, card.item.description, ...card.included.map(entry => entry.name)]
    .some(value => value.toLowerCase().includes(keyword.value))
}))
const listSummary = computed(() => {
  // Search can match both a package and a plugin inside it.
  const members = groupedPluginIds.value
  const direct = visibleCards.value.filter(card => !members.has(card.item.id)).length
  return {
    total: members.size + direct,
    breakdown: !props.parentId && !filtersActive.value
      ? { groups: visibleGroups.value.length, grouped: members.size, independent: direct }
      : undefined,
  }
})

const columns = computed(() => [
  { key: 'name', label: '名称', sortable: true },
  { key: 'type', label: '类型', sortable: true },
  { key: 'version', label: '版本' },
  { key: 'status', label: '状态', sortable: true },
  ...(props.flat ? [{ key: 'group', label: '所属插件包' }] : []),
  { key: 'actions', label: '操作' },
])
const collator = new Intl.Collator('zh-CN', { numeric: true })
const statusOrder = { 异常: 0, 待安装: 1, 已安装: 2 }
function sortDirection(key: string) {
  if (sort.value === key) return 'ascending'
  if (sort.value === '-' + key) return 'descending'
  return undefined
}
function toggleSort(key: string) {
  sort.value = sort.value === key ? '-' + key : sort.value === '-' + key ? '' : key
}
// Sort each set separately so packages always come before individual plugins.
const sortSign = computed(() => sort.value.startsWith('-') ? -1 : 1)
const tableGroups = computed(() => {
  const rows = visibleGroups.value
  if (sortDirection('name')) return [...rows].sort((a, b) => sortSign.value * collator.compare(a.group.name, b.group.name))
  if (sortDirection('status')) return [...rows].sort((a, b) => sortSign.value * (b.errors - a.errors || b.pending - a.pending))
  return rows
})
const tableCards = computed(() => {
  const rows = visibleCards.value.map(card => {
    const id = locations.value.get(card.item.id)
    return { ...card, owner: id && searchAcrossGroups.value ? { id, path: groupLabel(id) } : undefined }
  })
  if (sortDirection('name')) return rows.sort((a, b) => sortSign.value * collator.compare(a.item.name, b.item.name))
  if (sortDirection('type')) return rows.sort((a, b) => sortSign.value * collator.compare(a.type ?? '', b.type ?? ''))
  if (sortDirection('status')) return rows.sort((a, b) => sortSign.value * (statusOrder[a.status] - statusOrder[b.status]))
  return rows
})
const paging = useListPaging({
  directory: () => 'plugins:' + props.parentId, rows: () => props.list,
  total: () => tableGroups.value.length + tableCards.value.length,
  filters: () => [props.query, props.status, props.feature, props.flat, sort.value],
})
const pageGroups = computed(() => paging.slice(tableGroups.value))
const pageCards = computed(() => paging.slice(tableCards.value, tableGroups.value.length))
const groupDialog = ref(false)
const editing = ref<PluginGroup>()
const name = ref('')
const moveDialog = ref(false)
const moving = ref<AdminPlugin>()
const destination = ref('')
const error = ref('')

function edit(group?: PluginGroup) {
  editing.value = group
  name.value = group?.name ?? ''
  error.value = ''
  groupDialog.value = true
}
function saveGroup() {
  try {
    const id = imports.saveGroup(name.value, editing.value?.parentId ?? props.parentId, editing.value?.id)
    groupDialog.value = false
    if (filtersActive.value) void router.push(groupLink(id))
    ElMessage.success(editing.value ? '插件包已重命名' : '插件包已创建')
  } catch (cause) { error.value = (cause as Error).message }
}
async function dissolve(group: PluginGroup) {
  try {
    await ElMessageBox.confirm(`「${group.name}」中的插件和子插件包将移到上一级。保留已安装的插件、关联实例和授权。`,
      '解散插件包', { confirmButtonType: 'danger', confirmButtonText: '确认解散', cancelButtonText: '取消', type: 'warning' })
  } catch { return }
  try {
    imports.dissolveGroup(group.id)
    ElMessage.success('插件包已解散')
  } catch (cause) { ElMessage.error((cause as Error).message) }
}
function move(item: AdminPlugin) {
  moving.value = item
  destination.value = ''
  error.value = ''
  moveDialog.value = true
}
function saveMove() {
  if (!moving.value || !destination.value) return
  const target = destination.value === 'root' ? '' : destination.value
  try {
    imports.movePlugin(moving.value.id, target)
    moveDialog.value = false
    void router.push(groupLink(target))
    ElMessage.success(`已将「${moving.value.name}」移至${groupLabel(target)}`)
  } catch (cause) { error.value = (cause as Error).message }
}
defineExpose({ create: () => edit(), listSummary })
</script>

<template>
  <div :ref="paging.bind" class="page-body list-scroll plugin-directory" :class="{ 'as-list': list }">
    <table v-if="list" class="plugin-table" :class="{ 'with-group': flat }" aria-label="插件管理">
      <thead>
        <tr>
          <th v-for="column in columns" :key="column.key" scope="col" :class="'col-' + column.key"
            :aria-sort="column.sortable ? sortDirection(column.key) : undefined">
            <button v-if="column.sortable" type="button" class="sort-column" @click="toggleSort(column.key)">
              {{ column.label }}
              <component :is="sort === column.key ? ArrowUp : sort === '-' + column.key ? ArrowDown : ArrowUpDown"
                :size="14" aria-hidden="true" />
            </button>
            <template v-else>{{ column.label }}</template>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="{ group, total, pending, errors } in pageGroups" data-list-item :key="'group:' + group.id" class="group-row">
          <td>
            <RouterLink :to="groupLink(group.id)" class="row-name" :title="groupLabel(group.id)">
              <span class="row-icon"><Package :size="18" aria-hidden="true" /></span>
              <span class="row-title">{{ group.name }}</span>
              <small>{{ total }} 个插件</small>
            </RouterLink>
          </td>
          <td><span class="type-tag">插件包</span></td>
          <td class="muted">—</td>
          <td class="group-status">
            <span v-if="errors" class="has-errors">{{ errors }} 个异常</span>
            <span v-if="errors && pending" class="status-separator"> · </span>
            <span v-if="pending">{{ pending }} 个待安装</span>
            <template v-if="!errors && !pending">—</template>
          </td>
          <td class="col-actions">
            <AdminPluginGroupMenu v-if="admin.canManagePlatform" :name="group.name" @rename="edit(group)" @dissolve="dissolve(group)" />
            <span v-else class="muted">—</span>
          </td>
        </tr>
        <tr v-for="{ item, type, icon, status: state, owner } in pageCards" data-list-item :key="'plugin:' + item.id" :data-bundle-type="type">
          <td>
            <RouterLink :to="pluginLink(item.id)" class="row-name" :title="[item.name, item.description].filter(Boolean).join('\n')">
              <span class="row-icon"><component :is="icon" :size="17" aria-hidden="true" /></span>
              <span class="row-title">{{ item.name }}</span>
            </RouterLink>
            <RouterLink v-if="owner && !flat" class="group-path" :title="owner.path" :to="groupLink(owner.id)">{{ owner.path }}</RouterLink>
          </td>
          <td><span v-if="type" class="type-tag">{{ pluginTypeLabel(type) }}</span><span v-else class="muted">—</span></td>
          <td class="row-version" :title="'v' + item.version">v{{ item.version }}</td>
          <td>
            <RouterLink v-if="state === '异常'" :to="pluginLink(item.id)" class="plugin-state" :data-state="state"
              :aria-label="'查看异常原因：' + item.name" title="查看异常原因">{{ state }}</RouterLink>
            <span v-else class="plugin-state" :data-state="state">{{ state }}</span>
          </td>
          <td v-if="flat">
            <RouterLink v-if="owner" class="group-path" :title="owner.path" :to="groupLink(owner.id)">{{ owner.path }}</RouterLink>
            <span v-else class="muted">未分组</span>
          </td>
          <td class="col-actions">
            <el-dropdown trigger="click" placement="bottom-end" :persistent="false">
              <button type="button" class="package-more" :aria-label="'更多操作：' + item.name"><Ellipsis :size="19" /></button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item :icon="Info" @click="router.push(pluginLink(item.id))">查看详情</el-dropdown-item>
                  <template v-if="admin.canManagePlatform">
                    <el-dropdown-item :icon="MoveRight" @click="move(item)">移动</el-dropdown-item>
                    <el-dropdown-item v-if="!item.pendingInstallation" :icon="Upload" @click="$emit('upgrade', item)">升级</el-dropdown-item>
                    <el-dropdown-item divided class="plugin-remove" :icon="Trash2" @click="$emit('remove', item)">
                      {{ item.pendingInstallation ? '删除待安装记录' : '卸载' }}
                    </el-dropdown-item>
                  </template>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </td>
        </tr>
      </tbody>
    </table>
    <section v-if="!list && pageGroups.length" aria-label="插件包">
      <h2 class="collection-title">插件包 <span>{{ visibleGroups.length }} 个，含 {{ groupedPluginIds.size }} 个插件</span></h2>
      <div class="admin-resource-grid">
        <article v-for="{ group, total, children, pending, errors } in pageGroups" data-list-item :key="group.id" class="package-card">
          <RouterLink :to="groupLink(group.id)" class="package-open">
            <span class="package-icon"><Package :size="22" :stroke-width="1.7" /></span>
            <span class="package-name">
              <strong>{{ group.name }}</strong>
              <small><span v-if="children">{{ children }} 个子包 · </span>{{ total }} 个插件<em v-if="pending"> · {{ pending }} 个待安装</em><em v-if="errors" class="has-errors"> · {{ errors }} 个异常</em></small>
            </span>
          </RouterLink>
          <AdminPluginGroupMenu v-if="admin.canManagePlatform" :name="group.name" @rename="edit(group)" @dissolve="dissolve(group)" />
        </article>
      </div>
    </section>
    <section v-if="!list && pageCards.length" aria-label="插件">
      <h2 v-if="visibleGroups.length" class="collection-title">{{ filtersActive ? '匹配的插件' : '插件' }} <span>{{ visibleCards.length }} 个</span></h2>
      <div class="admin-resource-grid plugin-grid">
        <AssistantCard v-for="{ item, type, icon, status: state } in pageCards" data-list-item :key="item.id"
          :name="item.name" :description="item.description" :icon-component="icon" :data-bundle-type="type"
          :detail="pluginLink(item.id)" compact>
          <template #subtitle><small class="version">v{{ item.version }}</small></template>
          <template #more>
            <el-dropdown-item :icon="Info" @click="router.push(pluginLink(item.id))">查看详情</el-dropdown-item>
            <el-dropdown-item v-if="admin.canManagePlatform" :icon="MoveRight" @click="move(item)">移动</el-dropdown-item>
          </template>
          <template #metadata>
            <span v-if="type" class="type-tag">{{ pluginTypeLabel(type) }}</span>
            <RouterLink v-if="searchAcrossGroups" class="group-path" :to="groupLink(locations.get(item.id) ?? '')">{{ groupLabel(locations.get(item.id) ?? '') }}</RouterLink>
            <RouterLink :to="pluginLink(item.id)" class="plugin-state" :data-state="state"
              :aria-label="state === '异常' ? '查看异常原因：' + item.name : state">{{ state }}</RouterLink>
          </template>
        </AssistantCard>
      </div>
    </section>
    <el-empty v-if="!visibleCards.length && !visibleGroups.length"
      :description="!filtersActive ? '暂无插件，可导入插件或从其他位置移入' : parentId ? '当前插件包内没有符合条件的插件' : '没有符合条件的插件或插件包'" :image-size="80" />
  </div>

  <ListPagination :paging="paging" />
  <el-dialog v-model="groupDialog" class="organization-dialog" :title="editing ? '重命名插件包' : '新建插件包'"
    width="min(430px, calc(100vw - 28px))" append-to-body align-center>
    <el-form label-position="top" @submit.prevent="saveGroup">
      <el-form-item label="插件包名称" :error="error"><el-input v-model="name" placeholder="输入插件包名称" maxlength="60" autofocus @input="error = ''" /></el-form-item>
    </el-form>
    <template #footer><el-button @click="groupDialog = false">取消</el-button>
      <el-button type="primary" :disabled="!name.trim()" @click="saveGroup">{{ editing ? '保存' : '创建' }}</el-button></template>
  </el-dialog>
  <el-dialog v-model="moveDialog" class="organization-dialog" title="移动插件" width="min(460px, calc(100vw - 28px))" append-to-body align-center>
    <template v-if="moving">
      <p class="move-origin">{{ moving.name }} · {{ groupLabel(locations.get(moving.id) ?? '') }}</p>
      <el-form label-position="top"><el-form-item label="目标位置" :error="error">
        <el-select v-model="destination" placeholder="请选择目标位置" @change="error = ''">
          <el-option v-if="locations.has(moving.id)" value="root" label="未分组" />
          <el-option v-for="group in groups.filter(g => g.id !== locations.get(moving!.id))" :key="group.id" :value="group.id" :label="groupLabel(group.id)" />
        </el-select>
      </el-form-item></el-form>
      <small class="muted">移动仅调整插件归类，保留原应用实例、配置和授权。</small>
    </template>
    <template #footer><el-button @click="moveDialog = false">取消</el-button>
      <el-button type="primary" :disabled="!destination" @click="saveMove">确认移动</el-button></template>
  </el-dialog>
</template>

<style scoped>
.plugin-directory section + section { margin-top: 24px; }
.collection-title { display: flex; align-items: baseline; gap: 8px; margin: 6px 0 12px; font-size: 15px; font-weight: 600; }
.collection-title span, .version, .package-name small, .package-name em { font-size: 12px; color: var(--text-secondary); font-weight: 400; font-style: normal; }
.package-card, .package-open { display: flex; align-items: center; min-width: 0; gap: 12px; }
.package-card { padding: 0 10px 0 15px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); }
.package-card:hover, .plugin-directory :deep(.package-more:hover) { background: var(--admin-row-hover, var(--surface-hover)); }
.package-open { flex: 1; padding-block: 14px; color: var(--text); }
.package-icon, .plugin-directory :deep(.package-more) { display: grid; place-items: center; flex: none; border-radius: 10px; }
.package-icon { color: var(--muted); background: var(--surface-muted); width: 38px; height: 38px; }
.package-name { min-width: 0; overflow-wrap: anywhere; }
.package-name strong { display: block; font-size: 15px; font-weight: 600; }
.package-name small { display: block; margin-top: 4px; }
.plugin-directory :deep(.package-more) { border: none; width: 32px; height: 32px; color: var(--text-secondary); background: transparent; }
.plugin-grid :deep(.assistant-card) { background: var(--surface); border: 1px solid var(--line); box-shadow: none; }
.plugin-grid :deep(.assistant-card:hover) { border-color: var(--admin-control-border); }
[data-bundle-type="连接器"] { --tint: #e5f4ef; --ink: #1d6b58; }
[data-bundle-type="工具"] { --tint: #efecfb; --ink: #5a46a0; }
[data-bundle-type="能力扩展"] { --tint: #fff2e2; --ink: #915014; }
.type-tag, .row-icon, .plugin-grid :deep(.assistant-avatar) { color: var(--ink, var(--muted)); background: var(--tint, var(--surface-muted)); }
.type-tag { padding: 2px 7px; border-radius: 5px; white-space: nowrap; }
.plugin-grid :deep(.resource-card-elements) { flex: 1 1 100%; }
.plugin-state, .group-path { position: relative; z-index: 1; color: var(--text-secondary); }
.group-path { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.plugin-state { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; margin-inline-start: auto; }
.plugin-state::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.plugin-state[data-state="已安装"] { color: #157558; }
.plugin-state[data-state="异常"], .has-errors { color: #b53434; }
a.plugin-state:hover, .group-path:hover { text-decoration: underline; }
.move-origin { margin: 0 0 16px; overflow-wrap: anywhere; }

.as-list { margin: var(--page-body-start) var(--page-control-inline) 0; padding: 0 0 12px; scroll-padding-top: 44px; }
.plugin-table {
  width: 100%; min-width: 650px; border-spacing: 0; table-layout: fixed; text-align: start;
  font-size: 13px; font-variant-numeric: tabular-nums; background: var(--surface);
}
.plugin-table.with-group { min-width: 740px; }
.plugin-table :is(th, td) { padding: 6px 12px; border-bottom: 1px solid var(--line); text-align: start; }
.plugin-table th { height: 42px; font-weight: 600; color: var(--text-secondary); background: var(--admin-header-surface); }
.plugin-table th:first-child { border-start-start-radius: 9px; }
.plugin-table th:last-child { border-start-end-radius: 9px; }
.plugin-table td { height: 54px; background: var(--surface); }
.plugin-table tbody tr:is(:hover, :focus-within) td { background: var(--admin-row-hover); }
.plugin-table .col-type { width: 140px; }
.plugin-table .col-version { width: 120px; }
.plugin-table .col-status { width: 180px; }
.plugin-table .col-group { width: 20%; }
.plugin-table .col-actions { width: 80px; text-align: center; position: sticky; right: 0; z-index: 1; }
.col-actions :deep(.el-dropdown) { vertical-align: middle; }
.col-actions :deep(.package-more:hover) { color: var(--text); background: var(--surface-hover); }
:global(.el-dropdown-menu__item.plugin-remove) { color: var(--el-color-danger-dark-2); }
:global(.el-dropdown-menu__item.plugin-remove:is(:focus, :hover)) { background: var(--el-color-danger-light-9); }
.sort-column { display: flex; align-items: center; gap: 6px; padding: 0; height: 28px; border: 0; background: none; color: inherit; }
.sort-column svg { color: var(--muted); }
.sort-column:hover { color: var(--text); }
th[aria-sort] .sort-column { color: var(--accent); }
th[aria-sort] .sort-column svg, .sort-column:hover svg { color: inherit; }
.row-name { display: flex; align-items: center; gap: 10px; width: fit-content; max-width: 100%; }
.row-name:hover .row-title { color: var(--link); }
.row-icon { display: grid; place-items: center; flex: none; width: 30px; height: 30px; border-radius: 8px; }
.row-title, .row-version { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.row-title { font-size: 14px; font-weight: 500; }
.row-name small { flex: none; color: var(--muted); font-size: 12px; }
.group-row .type-tag { background: var(--surface-hover); color: var(--text-secondary); }
.group-status, .row-version { color: var(--text-secondary); }
.group-status span { white-space: nowrap; }
.plugin-table .type-tag { font-size: 12px; }
.plugin-table .group-path { display: block; }
.row-name + .group-path { margin-left: 40px; font-size: 12px; }
.plugin-table .plugin-state, .plugin-table .group-path { position: static; }
@container (max-width: 950px) {
  .plugin-table :is(th, td) { padding-inline: 8px; }
  .plugin-table .col-type { width: 100px; }
  .plugin-table .col-version { width: 92px; }
  .plugin-table .col-status { width: 164px; }
  .plugin-table.with-group .col-status { width: 100px; }
  .plugin-table .col-actions { width: 62px; }
}
@container (max-width: 780px) {
  .plugin-table { min-width: 510px; }
  .plugin-table.with-group { min-width: 616px; }
  .plugin-table .col-type { width: 88px; }
  .plugin-table .col-version { width: 76px; }
  .plugin-table .col-status { width: 100px; }
  .plugin-table .col-actions { width: 58px; padding-inline: 6px; }
  .group-status span { display: block; }
  .group-status .status-separator { display: none; }
  .as-list { scroll-padding-right: 58px; }
}
@container (max-width: 650px) {
  .plugin-table.with-group .col-actions { box-shadow: -1px 0 var(--line); }
}
@container (max-width: 535px) {
  .plugin-table { min-width: clamp(476px, calc(100% + 176px), 548px); }
  .plugin-table.with-group { min-width: clamp(580px, calc(100% + 288px), 660px); }
  .plugin-table .col-type { width: 80px; }
  .plugin-table .col-group { width: 112px; }
  .plugin-table .col-actions { box-shadow: -3px 0 6px -3px #1e36552b; }
  .row-name { gap: 6px; }
  .row-title { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; white-space: normal; overflow-wrap: anywhere; line-height: 1.4; }
  .row-icon { width: 26px; height: 26px; }
  .row-name + .group-path { margin-left: 32px; }
}
@media (pointer: coarse) { .plugin-directory :deep(.package-more) { height: 44px; width: 44px; } }
</style>
