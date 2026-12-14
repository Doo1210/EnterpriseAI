<script setup lang="ts" generic="P extends PermissionLevel">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Search, Plus, PanelLeftClose } from 'lucide-vue-next'
import {
  matchesMember, permissionLabels, sameLimit, type GrantDirectory, type GrantSelection, type MemberEdits,
  type MemberValue, type PermissionLevel, type PermissionRow,
} from '@/grantMembers'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import ResourceGrantPicker from './ResourceGrantPicker.vue'
import DepartmentPathTooltip from './DepartmentPathTooltip.vue'
import ResourceGrantPermissionSelect from './ResourceGrantPermissionSelect.vue'

const props = defineProps<{
  open: boolean
  title: string
  objectName?: string
  directory: GrantDirectory
  originalRows: PermissionRow<P>[]
  levels: readonly P[]
  ownerId?: string
  membersOnly?: boolean
  allowEveryone?: boolean
  readOnly?: boolean
  blockAdd?: boolean
  showQuota?: boolean
  allowRestore?: boolean
  workspace?: boolean
  startAdding?: boolean
  editorKeys: string[]
}>()
const emit = defineEmits<{ 'update:open': [value: boolean]; save: []; restore: [id: string] }>()
const edits = defineModel<MemberEdits<P>>('edits', { required: true })
const showPicker = ref(false)
const search = ref('')
const selected = ref(new Set<string>())
const undo = shallowRef<MemberEdits<P>>()
const dirty = computed(() => props.open && edits.value.size > 0)
const bulkChange = computed(() => props.open && edits.value.size >= 2)
const { beforeClose, confirmDiscard } = useUnsavedChanges(bulkChange, props.editorKeys)
const addLabel = computed(() => props.workspace ? '新增成员' : '新增授权')
const removeLabel = computed(() => props.workspace ? '移除' : '撤回')
type Row = PermissionRow<P>
const originals = computed(() => new Map(props.originalRows.map(row => [row.id, row])))
const existing = computed(() => new Set(originals.value.keys()))
const removed = computed(() => new Set([...edits.value].filter(([, value]) => !value).map(([id]) => id)))
const pending = computed(() => new Set([...edits.value.keys()].filter(id => !existing.value.has(id))))
const currentRows = computed(() => props.originalRows.filter(row => matchesMember(row, search.value))
  .map(row => ({ ...row, value: edits.value.get(row.id) ?? row.value })))
const newRows = computed<Row[]>(() => props.directory.people
  .filter(person => pending.value.has(person.id) && matchesMember(person, search.value))
  .map(person => ({ ...person, value: edits.value.get(person.id)! })))
function canChangePermission(row: Row) {
  return !props.readOnly && !row.locked && (!props.workspace || (row.user && row.user.status !== 'disabled'))
}
function canSelect(row: Row) {
  return canChangePermission(row) && !removed.value.has(row.id)
}
function rosterSection(adding: boolean, rows: Row[]) {
  const selectable = rows.filter(canSelect)
  const selection = selectable.filter(row => selected.value.has(row.id))
  return { adding, rows, selectable, selection, allSelected: !!selection.length && selection.length === selectable.length }
}
const sections = computed(() => [
  rosterSection(true, newRows.value),
  rosterSection(false, currentRows.value),
].filter(section => !section.adding || section.rows.length))
const changeText = computed(() => {
  const count = edits.value.size - pending.value.size - removed.value.size
  return [pending.value.size && '新增 ' + pending.value.size + ' 人', count && '修改 ' + count + ' 人',
    removed.value.size && removeLabel.value + ' ' + removed.value.size + ' 人'].filter(Boolean).join(' · ')
})

const lists = ref<HTMLElement[]>([])
function scrollToTop() {
  for (const el of lists.value) el.scrollTop = 0
}
watch(search, () => {
  selected.value.clear()
  scrollToTop()
})
watch(() => props.open, open => {
  if (!open) return
  search.value = ''
  showPicker.value = !props.readOnly && !!props.startAdding
  selected.value.clear()
  undo.value = undefined
}, { immediate: true })

function selectRows(rows: Row[], checked: boolean) {
  for (const row of rows) {
    if (checked) selected.value.add(row.id)
    else selected.value.delete(row.id)
  }
}
function choose({ ids, checked, scope, groupId }: GrantSelection) {
  if (props.readOnly || props.blockAdd) return
  undo.value = undefined
  for (const id of ids) {
    if (existing.value.has(id)) continue
    if (!checked) {
      selected.value.delete(id)
      edits.value.delete(id)
    } else {
      const current = edits.value.get(id)
      if (!current) edits.value.set(id, { permission: props.levels[0]!, scope, sourceGroupIds: groupId ? [groupId] : undefined })
      else if (groupId && (current.sourceGroupIds || current.scope) && !current.sourceGroupIds?.includes(groupId)) {
        edits.value.set(id, { ...current, sourceGroupIds: [...(current.sourceGroupIds ?? []), groupId] })
      } else if (!groupId && current.sourceGroupIds) {
        edits.value.set(id, { ...current, scope, sourceGroupIds: scope ? current.sourceGroupIds : undefined })
      }
    }
  }
  if (checked) {
    search.value = ''
    void nextTick(() => lists.value.find(el => el.classList.contains('is-new'))?.scrollTo({ top: 0 }))
  }
}
function update(row: Row, patch: Partial<MemberValue<P>>) {
  if (!row.value || !canChangePermission(row) || edits.value.get(row.id) === null) return
  const value = { ...row.value, ...patch }
  const original = originals.value.get(row.id)?.value
  if (original && original.permission === value.permission && sameLimit(value, original)) edits.value.delete(row.id)
  else edits.value.set(row.id, value)
}
function setPermission(rows: Row[], permission: P) {
  if (!rows.length || !props.levels.includes(permission) || props.readOnly || props.blockAdd) return
  undo.value = new Map(edits.value)
  for (const row of rows) update(row, { permission })
  selectRows(rows, false)
}
function setLimit(row: Row, quota?: number, period: 'day' | 'month' = 'month') {
  undo.value = undefined
  update(row, { quota, period: quota ? period : undefined })
}
function changeLimit(row: Row, event: Event) {
  const input = event.target as HTMLInputElement
  if (!input.validity.valid || (input.value && !Number.isSafeInteger(input.valueAsNumber))) {
    ElMessage.warning('Token 限额请填写正整数，留空表示不限。')
    input.value = String(row.value?.quota ?? '')
    return
  }
  setLimit(row, input.value ? input.valueAsNumber : undefined, row.value?.period)
}
function revoke(rows: Row[]) {
  undo.value = new Map(edits.value)
  for (const row of rows) {
    if (!row.locked) edits.value.set(row.id, null)
  }
  selectRows(rows, false)
}
function resetRow(id: string) {
  selected.value.delete(id)
  edits.value.delete(id)
  undo.value = undefined
}
function undoChange() {
  if (undo.value) edits.value = undo.value
  undo.value = undefined
  selected.value.clear()
}

async function cancel() {
  if (await confirmDiscard()) emit('update:open', false)
}
</script>

<template>
  <el-dialog :model-value="open" :title="title" :width="showPicker ? '1072px' : '720px'"
    class="grant-manager" align-center append-to-body destroy-on-close :before-close="beforeClose" :close-on-click-modal="false"
    @update:model-value="emit('update:open', $event)">
    <template #header="{ titleId }">
      <div class="grant-title">
        <h2 :id="titleId">{{ title }}</h2>
        <span :title="objectName">{{ objectName }}</span>
      </div>
    </template>
    <slot v-if="readOnly && $slots.readonly" name="readonly" />
    <template v-else>
      <slot name="notes" />
      <div class="grant-body" :class="{ expanded: showPicker, compact: readOnly && workspace && originalRows.length <= 5 }">
        <div class="grant-toolbar">
          <el-input v-model="search" clearable :prefix-icon="Search" :aria-label="workspace ? '搜索空间成员' : '搜索授权名单'"
            :placeholder="workspace ? '搜索成员名单' : '搜索授权名单'" />
          <el-button v-if="!readOnly" :type="showPicker ? 'default' : 'primary'" :icon="showPicker ? PanelLeftClose : Plus"
            :disabled="blockAdd && !showPicker" :aria-expanded="showPicker" @click="showPicker = !showPicker">
            {{ showPicker ? '收起' + addLabel : addLabel }}
          </el-button>
        </div>
        <ResourceGrantPicker v-if="!readOnly" v-show="showPicker" :workspace="workspace" :directory="directory" :owner-id="ownerId"
          :existing="existing" :pending="pending" :removed="removed" :members-only="!!membersOnly"
          :allow-everyone="!!allowEveryone" @choose="choose" />
        <div class="grant-roster" :class="{ 'has-quota': showQuota, 'has-levels': levels.length > 1, 'is-readonly': readOnly }">
          <section v-for="section in sections" :key="String(section.adding)" ref="lists" class="grant-list"
            :class="{ 'is-new': section.adding }" :aria-label="section.adding ? '待新增名单' : workspace ? '当前成员' : '当前授权列表'" tabindex="0">
            <div class="grant-head grant-grid" :class="{ 'grant-bulk': section.selection.length }">
              <input v-if="!readOnly" type="checkbox" :aria-label="section.adding ? '全选待新增成员' : workspace ? '全选可管理的成员' : '全选可撤回的授权'"
                :checked="section.allSelected" :disabled="!section.selectable.length"
                :indeterminate.prop="!!section.selection.length && !section.allSelected"
                @change="selectRows(section.selectable, ($event.target as HTMLInputElement).checked)" />
              <template v-if="section.selection.length">
                <div class="grant-selection">
                  <strong v-if="section.adding">待新增 {{ section.rows.length }} 人</strong>
                  <strong>已选 {{ section.selection.length }} 人</strong>
                  <button type="button" class="clear-checks" @click="selectRows(section.selection, false)">取消选择</button>
                </div>
                <ResourceGrantPermissionSelect v-if="levels.length > 1 && !blockAdd" :levels="levels"
                  :label="section.adding ? '批量设置授权' : '批量修改权限'"
                  @update:model-value="setPermission(section.selection, $event)" />
                <div class="grant-op">
                  <button v-if="section.adding" type="button" class="revoke"
                    @click="choose({ ids: section.selection.map(row => row.id), checked: false })">批量移除</button>
                  <button v-else type="button" class="revoke" @click="revoke(section.selection)">批量{{ removeLabel }}</button>
                </div>
              </template>
              <template v-else>
                <span><strong>{{ section.adding ? '待新增' : workspace ? '当前成员' : '已授权' }}</strong> {{ section.rows.length }} 人</span>
                <span class="grant-login">用户名</span><span class="grant-dept">所属部门</span>
                <span>{{ showQuota ? 'Token 限额' : '权限' }}</span><span v-if="!readOnly" class="grant-op">操作</span>
              </template>
            </div>
            <div v-for="row in section.rows" :key="row.id" class="grant-row grant-grid"
              :class="{ checked: selected.has(row.id), removed: removed.has(row.id) }">
              <input v-if="canSelect(row)" v-model="selected" type="checkbox"
                :value="row.id" :aria-label="'选择 ' + row.name" />
              <span v-else-if="!readOnly" class="grant-space" />
              <div class="grant-person" :title="[row.name, row.login, row.path, row.origin].filter(Boolean).join(' · ')">
                <span class="grant-avatar" aria-hidden="true">{{ row.name.slice(0, 1) }}</span>
                <div>
                  <strong>{{ row.name }}</strong>
                  <small v-if="row.dismissed">已移除</small>
                  <small v-else-if="!row.user || row.user.status === 'disabled'">已停用</small>
                  <small v-else-if="row.retained">{{ row.retained }}</small>
                  <small v-else-if="edits.has(row.id) && !section.adding && !removed.has(row.id)" class="changed">已修改</small>
                  <small class="grant-sub">{{ row.login }}<DepartmentPathTooltip :path="row.path">
                    <span title=""> · {{ row.department }}</span>
                  </DepartmentPathTooltip></small>
                </div>
              </div>
              <span class="grant-login" :title="row.login">{{ row.login }}</span>
              <DepartmentPathTooltip :path="row.path">
                <span class="grant-dept">{{ row.department }}</span>
              </DepartmentPathTooltip>
              <span v-if="removed.has(row.id)" class="revoke">待{{ removeLabel }}</span>
              <span v-else-if="!row.value" class="creator-role">可管理</span>
              <span v-else-if="readOnly || (!canChangePermission(row) && !row.retained)">{{ row.dismissed ? '已移除' : permissionLabels[row.value.permission] }}</span>
              <div v-else-if="showQuota && !row.locked" class="grant-quota">
                <input type="number" min="1" step="1" :value="row.value.quota" :aria-label="row.name + '的 Token 限额'" placeholder="不限"
                  @change="changeLimit(row, $event)" />
                <select v-if="row.value.quota" :value="row.value.period" :aria-label="row.name + '的限额周期'"
                  @change="setLimit(row, row.value.quota, ($event.target as HTMLSelectElement).value as 'day' | 'month')">
                  <option value="month">每月</option><option value="day">每日</option>
                </select>
              </div>
              <ResourceGrantPermissionSelect v-else-if="!row.locked && !blockAdd && (levels.length > 1 || !levels.includes(row.value.permission))"
                :label="row.name + (workspace ? '的权限' : '的授权权限')" :levels="levels" :model-value="row.value.permission"
                @update:model-value="setPermission([row], $event)" />
              <span v-else>{{ permissionLabels[row.value.permission] }}</span>
              <div v-if="!readOnly" class="grant-op">
                <button v-if="section.adding" type="button" :aria-label="'移除 ' + row.name" @click="resetRow(row.id)">移除</button>
                <button v-else-if="removed.has(row.id)" type="button" @click="resetRow(row.id)">撤销</button>
                <template v-else>
                  <button v-if="row.dismissed && allowRestore" type="button" :disabled="dirty" @click="emit('restore', row.id)">恢复</button>
                  <button v-if="!row.locked" type="button" class="revoke"
                    :aria-label="workspace ? '移除 ' + row.name : '撤回 ' + row.name + '的授权'" @click="revoke([row])">{{ removeLabel }}</button>
                  <span v-else-if="!row.dismissed" :title="row.retained || '由归属人办理'">—</span>
                </template>
              </div>
            </div>
            <p v-if="!section.rows.length" class="grant-empty">{{ search.trim() ? '没有匹配的成员' : workspace ? '暂无成员' : '暂无已授权成员' }}</p>
          </section>
        </div>
      </div>
      <slot name="details" />
    </template>
    <template #footer>
      <el-button v-if="readOnly" @click="cancel">关闭</el-button>
      <div v-else class="grant-footer">
        <div aria-live="polite">
          <span v-if="dirty">{{ changeText }}</span>
          <span v-else-if="search.trim()">匹配 {{ currentRows.length }} 人，共 {{ originalRows.length }} 人</span>
          <span v-else>共 {{ originalRows.length }} 人</span>
          <button v-if="undo && dirty" type="button" @click="undoChange">撤销上一步</button>
        </div>
        <el-button @click="cancel">取消</el-button>
        <el-button type="primary" :disabled="!dirty" @click="emit('save')">保存权限</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style>
body .el-dialog.grant-manager {
  --gap: clamp(10px, 1.6vw, 18px);
  --text: #17263e; --muted: #647596; --line: #e3eaf4; --surface-muted: #f5f7fb;
  --el-text-color-regular: #354766; --el-border-color: #d2ddef;
  display: flex; flex-direction: column; max-width: calc(100vw - 24px); max-height: calc(100dvh - 24px);
  padding: 0; border-radius: 14px; container: authorization / inline-size;
}
body .el-dialog.grant-manager:has(.grant-body) { height: 648px; }
body .el-dialog.grant-manager:has(.grant-body.compact) { height: 412px; }
body .el-dialog.grant-manager > .el-dialog__header { padding: 16px 48px 14px var(--gap); margin: 0; border: 0; }
body .el-dialog.grant-manager > .el-dialog__body {
  padding: 0 var(--gap); flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: auto; color: var(--text);
}
body .el-dialog.grant-manager > .el-dialog__footer {
  background: white; border-radius: 0 0 14px 14px; padding: 11px var(--gap); border-top: 1px solid var(--line);
}
.grant-manager input[type="checkbox"] { width: 15px; height: 15px; flex: none; margin: 0; accent-color: var(--accent); cursor: pointer; }
.grant-manager .el-input { --el-input-height: 32px; font-size: 13px; }
</style>

<style scoped>
.grant-title, .grant-toolbar, .grant-footer, .grant-selection, .grant-person, .grant-quota {
  display: flex; align-items: center; gap: 10px;
}
.grant-title h2 { margin: 0; flex: none; font-size: 18px; line-height: 24px; color: var(--text); }
.grant-title span { padding-left: 11px; border-left: 1px solid var(--line); color: var(--muted); }
.grant-title span, .grant-person > div, .grant-login, .grant-dept, .grant-sub {
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.grant-toolbar { min-width: 0; justify-content: space-between; }
.grant-toolbar .el-input { max-width: 254px; min-width: 0; }
.grant-toolbar .el-button { flex: none; padding-inline: 12px; }
.grant-body { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr);
  flex: 1; min-height: 188px; gap: 11px 14px; }
.grant-body.expanded { grid-template-columns: minmax(244px, 1fr) minmax(0, 2fr); }
.grant-body.expanded .grant-picker { grid-row: 1 / -1; }
.grant-roster { min-width: 0; min-height: 0; container: roster / inline-size; display: flex; flex-direction: column; }
.grant-list { min-height: 0; overflow: auto; overscroll-behavior: contain; font-size: 13px; flex: 1; }
.grant-list.is-new { flex: 0 1 auto; max-height: 46%; margin-bottom: 8px; }
.grant-list.is-new:has(+ section .grant-empty) { max-height: calc(100% - 114px); }
.grant-grid { --level: 110px; display: grid; align-items: center; gap: 8px; padding-inline: 10px;
  grid-template-columns: 21px minmax(0, 1.08fr) minmax(0, 1.32fr) minmax(0, .86fr) var(--level) 52px; }
.has-quota .grant-grid { --level: 145px; }
.is-readonly .grant-grid { grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.25fr) minmax(0, 1fr) 72px; }
.grant-head { position: sticky; top: 0; z-index: 1; min-height: 34px; color: var(--muted); font-size: 12px;
  border-radius: 6px; background: var(--surface-muted); }
.grant-head strong { font-weight: 600; color: #354766; margin-right: 4px; }
.grant-bulk { padding-block: 3px; background: var(--soft); }
.grant-bulk strong { margin-right: 0; color: var(--accent); }
.grant-selection { grid-column: 2 / -3; flex-wrap: wrap; row-gap: 0; }
.clear-checks { margin-left: auto; }
.grant-bulk .grant-op { grid-column: -2; }
.grant-grid .grant-level { width: 100%; }
.grant-row { min-height: 42px; border-bottom: 1px solid var(--line); color: #354766; }
.grant-row:hover { background: #f8faff; }
.grant-row.checked { background: #f1f5ff; }
.grant-row.removed { background: #fff7f6; }
.grant-row.removed .grant-person strong { text-decoration: line-through; }
.grant-person { min-width: 0; gap: 8px; }
.grant-person strong { color: var(--text); font-weight: 600; }
.grant-person small { margin-left: 4px; font-size: 11px; color: var(--muted); }
.creator-role, .grant-person .changed { color: var(--accent); }
.grant-roster:not(.is-readonly) .creator-role {
  display: flex; align-items: center; height: 28px; padding-inline: 10px; border-radius: 5px; background: var(--soft);
}
.grant-avatar { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; flex: none;
  background: #ecf3ff; color: #2e5bff; font-size: 12px; font-weight: 600; }
.grant-row:nth-child(3n) .grant-avatar { background: #e3f6f2; color: #077966; }
.grant-row:nth-child(3n+2) .grant-avatar { background: #f1edff; color: #7750cc; }
.grant-login, .grant-sub { color: var(--muted); }
.grant-row .grant-login { font-size: 12px; line-height: 16px; overflow-wrap: anywhere; white-space: normal;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.grant-person .grant-sub { display: none; margin-left: 0; }
.grant-op { display: flex; flex-wrap: wrap; justify-content: flex-end; }
.grant-op button, .grant-bulk button, .grant-footer button:not(.el-button) {
  border: none; color: var(--accent); cursor: pointer; background: transparent; padding: 2px 0; font: inherit; font-size: 13px;
}
.grant-op button:hover, .grant-bulk button:hover, .grant-footer button:not(.el-button):hover { text-decoration: underline; }
.grant-op button:disabled { color: var(--muted); cursor: default; }
.grant-row .revoke, .grant-bulk .revoke { color: #d52a3c; }
.grant-quota { gap: 3px; }
.grant-quota input, .grant-quota select { height: 28px; font: inherit; border: 1px solid var(--line); border-radius: 4px; color: inherit; }
.grant-quota input { min-width: 0; width: 100%; padding-inline: 4px; }
.grant-empty { padding: 12px 0; color: var(--muted); text-align: center; }
.grant-footer { flex-wrap: wrap; justify-content: flex-end; font-size: 13px; gap: 8px; }
.grant-footer > div { color: var(--muted); margin-right: auto; text-align: start; }
.grant-footer button:not(.el-button) { margin-left: 8px; }
.grant-footer .el-button { margin: 0; padding-inline: 13px; }
@container authorization (max-width: 740px) {
  .grant-body.expanded { gap: 8px; }
}
@container authorization (max-width: 630px) {
  .grant-body.expanded { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(120px, 40%) auto minmax(146px, 1fr);
    min-height: 314px; }
  .grant-body.expanded .grant-picker { grid-row: 1; }
  .grant-toolbar { gap: 6px; }
  .grant-toolbar .el-button { padding-inline: 7px; font-size: 13px; }
  .grant-toolbar .el-input { font-size: 12px; }
  .grant-footer { font-size: 12px; }
}
@container roster (max-width: 565px) {
  .is-readonly .grant-grid { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr) 60px; }
  .grant-grid { --level: 88px; gap: 5px; padding-inline: 5px;
    grid-template-columns: 17px minmax(0, 1.25fr) minmax(0, 1fr) var(--level) 52px; }
  .has-levels .grant-grid { --level: 104px; }
  .has-quota .grant-grid { --level: 125px; }
  .grant-login, .grant-row .grant-login, .grant-sub span { display: none; }
  .grant-person .grant-sub { display: block; }
  .grant-person { gap: 4px; }
}
@container roster (max-width: 425px) {
  .is-readonly .grant-grid { grid-template-columns: minmax(0, 1fr) 60px; }
  .grant-grid { --level: 80px; grid-template-columns: 16px minmax(0, 1fr) var(--level) 52px; }
  .has-quota .grant-grid { --level: 108px; }
  .grant-dept, .clear-checks, .has-quota .grant-avatar { display: none; }
  .grant-sub span { display: inline; }
  .grant-head { font-size: 12px; }
}
@container roster (max-width: 325px) {
  .grant-avatar { display: none; }
}
</style>
