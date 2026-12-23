<script setup lang="ts">
import FilterTabs from '@/components/FilterTabs.vue'
import PageHeader from '@/components/PageHeader.vue'
import AutomationRuleFields from '@/components/AutomationRuleFields.vue'
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Clock,
  Ellipsis,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Pause,
  Play,
  ChevronRight,
  FileClock,
} from 'lucide-vue-next'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  usePersonalAutomationsStore,
  type AutomationDraft,
  type PersonalAutomation,
} from '@/stores/personalAutomations'
import {
  automationSummary,
  automationRule,
  automationTimeZone,
  localAutomationTime,
  nextAutomationRun,
  validateAutomationTiming,
} from '@/automationSchedule'
import { usePlatformStore } from '@/stores/platform'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import { importantTaskChanges } from '@/editProtection'

const platform = usePlatformStore()
const automation = usePersonalAutomationsStore()
const route = useRoute()
const router = useRouter()
const statuses = { active: '已开启', paused: '已暂停', ended: '已结束', all: '全部' }
const filters = ['active', 'paused', 'ended', 'all'] as const
const query = computed({
  get: () => typeof route.query.q === 'string' ? route.query.q : '',
  set: (value: string) => { void router.replace({ query: { ...route.query, q: value || undefined } }) },
})
const filter = computed({
  get: () => filters.find(value => value === route.query.status) ?? 'active',
  set: (value: (typeof filters)[number]) => { void router.replace({ query: { ...route.query, status: value === 'active' ? undefined : value } }) },
})
const detailRequested = computed(() => route.name === 'personal-automation-detail')
const selectedId = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const detailTab = computed({
  get: (): 'rule' | 'runs' => route.query.tab === 'runs' ? 'runs' : 'rule',
  set: (value: 'rule' | 'runs') => { void router.replace({ query: { ...route.query, tab: value === 'runs' ? value : undefined } }) },
})
const listLocation = computed(() => {
  const { tab, task, ...query } = route.query
  return { name: 'personal-automations', query }
})
const searchField = ref<HTMLInputElement>()
const detailPanel = ref<HTMLElement>()
const listScroll = ref<HTMLElement>()
let savedListScroll = 0
let lastOpenedId = ''
const selected = computed(() => automation.tasks.find((task) => task.id === selectedId.value))
const endedCount = computed(() => automation.tasks.filter((task) => task.status === 'ended').length)
const rows = computed(() => {
  const term = query.value.trim().toLowerCase()
  return automation.tasks.filter(
    (task) =>
      (filter.value === 'all' || filter.value === task.status) &&
      [task.name, task.instruction, task.sessionId ?? ''].some((value) => value.toLowerCase().includes(term)),
  )
})
const emptyText = computed(() =>
  query.value.trim()
    ? '未找到匹配的任务'
    : filter.value === 'all'
      ? '暂无自动化任务'
      : `暂无${statuses[filter.value]}的任务`,
)
const editing = ref(false)
const creating = ref(false)
const expectedUpdatedAt = ref<string>()
const draft = ref<AutomationDraft>(newDraft())
const original = ref<AutomationDraft>(draft.value)
const generated = ref<Partial<Pick<AutomationDraft, 'customRule' | 'startAt'>>>({})
const formError = ref('')
const conflict = ref(false)
const historyLimit = ref(20)
const expandedRuns = reactive(new Set<string>())
const now = ref(new Date())
const clock = setInterval(() => {
  now.value = new Date()
}, 30_000)
onBeforeUnmount(() => clearInterval(clock))
const busy = computed(() => !!selected.value && automation.runningIds.includes(selected.value.id))
const importantChanges = computed(() => (editing.value || creating.value)
  && importantTaskChanges(original.value, draft.value, generated.value))
const { confirmDiscard } = useUnsavedChanges(importantChanges)
const linked = computed(() => platform.personalConversations.find((item) => item.id === selected.value?.sessionId))
const linkedAvailable = computed(() => !!linked.value && !linked.value.archived)
const nextSelected = computed(() => selected.value && nextTime(selected.value))
const history = computed(() => selected.value?.runs.slice(0, historyLimit.value) ?? [])

function switchDetailTab() {
  detailTab.value = detailTab.value === 'rule' ? 'runs' : 'rule'
  void nextTick(() => document.getElementById('automation-tab-' + detailTab.value)?.focus())
}
function newDraft(): AutomationDraft {
  const startAt = localAutomationTime()
  return {
    name: '',
    instruction: '',
    frequency: 'once',
    startAt,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    interval: 1,
    weekdays: [new Date(startAt.slice(0, 10) + 'T00:00:00Z').getUTCDay()],
    monthDay: Number(startAt.slice(8, 10)),
    target: 'new_once',
    assistantId: platform.preferredAssistantId,
    directory: {},
    customRule: '',
  }
}
function taskDraft(task: PersonalAutomation): AutomationDraft {
  const { id, status, runs, updatedAt, ...configuration } = task
  return {
    ...newDraft(),
    ...JSON.parse(JSON.stringify(configuration)),
    timeZone: automationTimeZone(task),
    weekdays: task.weekdays ?? [new Date(task.startAt.slice(0, 10) + 'T00:00:00Z').getUTCDay()],
    monthDay: task.monthDay ?? Number(task.startAt.slice(8, 10)),
  }
}
function formatDate(value: Date | string, task?: PersonalAutomation) {
  return new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: task && automationTimeZone(task),
  }).format(new Date(value))
}
function nextTime(task: PersonalAutomation) {
  if (task.status !== 'active') return undefined
  try {
    return nextAutomationRun(task, now.value)
  } catch {
    return undefined
  }
}
function relativeTime(value: Date) {
  const minutes = Math.ceil((value.getTime() - now.value.getTime()) / 60_000)
  if (minutes < 60) return `${Math.max(1, minutes)} 分钟后`
  if (minutes < 1440) return `${Math.floor(minutes / 60)} 小时后`
  return `${Math.floor(minutes / 1440)} 天后`
}
function targetLabel(task: AutomationDraft) {
  return task.target === 'session' ? '当前关联对话' : task.target === 'new_each' ? '每次新建对话' : '新建对话并复用'
}
function resetEditor(value: AutomationDraft, task?: PersonalAutomation) {
  draft.value = value
  original.value = { ...value, weekdays: value.weekdays?.slice() }
  generated.value = {}
  expectedUpdatedAt.value = task?.updatedAt
  formError.value = ''
  conflict.value = false
}
function updateDraft(current: AutomationDraft) {
  if (current.frequency !== draft.value.frequency) {
    if (current.frequency === 'custom' && !draft.value.customRule) generated.value.customRule = current.customRule
    if (['hourly', 'minutely'].includes(current.frequency)) generated.value.startAt = current.startAt
  }
  draft.value = current
}
watch(
  () => platform.currentUser.id,
  () => {
    editing.value = false
    creating.value = false
    savedListScroll = 0
    lastOpenedId = ''
    void router.replace({ name: 'personal-automations', query: {} })
  },
)
watch(selectedId, async () => {
  editing.value = false
  historyLimit.value = 20
  expandedRuns.clear()
  formError.value = ''
  await nextTick()
  if (detailRequested.value) detailPanel.value?.focus()
  else if (listScroll.value) {
    listScroll.value.scrollTop = savedListScroll
    const button = listScroll.value.querySelector<HTMLButtonElement>(`[data-task-id="${CSS.escape(lastOpenedId)}"]`)
    if (button) button.focus({ preventScroll: true })
    else searchField.value?.focus({ preventScroll: true })
  }
})

async function selectTask(id: string) {
  if (!(await confirmDiscard())) return
  editing.value = false
  savedListScroll = listScroll.value?.scrollTop ?? 0
  lastOpenedId = id
  await router.push({ name: 'personal-automation-detail', params: { id }, query: listLocation.value.query })
}
async function closeDetail() {
  if (!(await confirmDiscard())) return
  editing.value = false
  await router.push(listLocation.value)
}
async function cancelEdit() {
  if (!(await confirmDiscard())) return
  editing.value = false
  formError.value = ''
}
async function edit() {
  if (!selected.value || busy.value) return
  if (editing.value && !(await confirmDiscard())) return
  resetEditor(taskDraft(selected.value), selected.value)
  editing.value = true
  detailTab.value = 'rule'
}
function create() {
  resetEditor(newDraft())
  creating.value = true
}
async function closeCreate(done?: () => void) {
  if (!(await confirmDiscard())) return
  creating.value = false
  done?.()
}
function openConversation() {
  void router.push({ path: '/work/chat', query: { automation: '1' } })
}
function chooseCreation(method: 'chat' | 'manual') {
  if (method === 'chat') openConversation()
  else create()
}
function save() {
  const task = creating.value ? undefined : selected.value
  formError.value = validateAutomationTiming(
    draft.value,
    !!task && automationRule(task) === automationRule(draft.value),
  )
  if (formError.value) return
  if (task?.updatedAt !== expectedUpdatedAt.value) {
    formError.value = '任务已在其他页面修改，请重新加载后核对。当前草稿已保留。'
    conflict.value = true
    return
  }
  const result = automation.save(draft.value, task?.id, expectedUpdatedAt.value)
  if (!result) {
    formError.value = '保存失败，请检查名称、指令、助理、工作目录和关联会话。'
    return
  }
  const wasCreating = creating.value
  editing.value = false
  creating.value = false
  if (wasCreating) {
    void router.push({ name: 'personal-automation-detail', params: { id: result.id },
      query: { ...listLocation.value.query, q: undefined, status: 'all' } })
  }
  ElMessage.success(wasCreating ? '已新建任务' : '已保存任务')
}
function pause() {
  if (selected.value) automation.setPaused(selected.value.id, selected.value.status === 'active')
}
async function run() {
  const task = selected.value
  if (!task) return
  const record = await automation.runNow(task.id)
  if (selectedId.value === task.id) {
    detailTab.value = 'runs'
    historyLimit.value = 20
  }
  if (record?.error) ElMessage.error(record.error)
  else if (record) ElMessage.success('已完成模拟投递，可打开会话查看')
}
function openSession(id?: string) {
  const conversation = platform.personalConversations.find((item) => item.id === id)
  if (!conversation || conversation.archived) {
    ElMessage.warning('此会话已归档或不可访问')
    return
  }
  void router.push('/work/chat/' + id)
}
async function confirmRemoval(task?: PersonalAutomation) {
  const account = platform.currentUser.id
  try {
    await ElMessageBox.confirm(
      task
        ? `删除「${task.name}」及其运行记录？相关会话和已投递的消息将保留。`
        : `清除全部 ${endedCount.value} 项已结束任务及其运行记录？相关会话将保留。`,
      task ? '删除任务' : '清除已结束任务',
      { confirmButtonType: 'danger', confirmButtonText: task ? '删除' : '清除', cancelButtonText: '取消', type: 'warning', autofocus: false },
    )
  } catch {
    return
  }
  if (account !== platform.currentUser.id || (task && automation.runningIds.includes(task.id))) return
  if (task) automation.remove(task.id)
  else automation.clearEnded()
  if (!selected.value && selectedId.value) await closeDetail()
}
</script>

<template>
  <section class="page-surface page-with-control-inset automation-page" aria-label="自动化任务">
    <div class="automation-layout">
      <div v-if="!detailRequested" class="automation-list-pane">
        <div class="automation-content list-column">
          <PageHeader title="自动化任务">
            <template #actions
              ><el-dropdown
                class="automation-create"
                split-button
                type="primary"
                trigger="click"
                placement="bottom-end"
                @click="openConversation"
                @command="chooseCreation"
              >
                <span class="automation-create-label"><Plus :size="15" />新建</span>
                <template #dropdown
                  ><el-dropdown-menu
                    ><el-dropdown-item command="chat"><MessageSquare :size="15" />在会话中创建</el-dropdown-item
                    ><el-dropdown-item command="manual"
                      ><Pencil :size="15" />手动创建</el-dropdown-item
                    ></el-dropdown-menu
                  ></template
                >
              </el-dropdown></template
            >
            <div class="page-toolbar page-tab-toolbar automation-query">
              <FilterTabs
                v-model="filter"
                label="任务状态"
                :options="filters.map((value) => ({ value, label: statuses[value] }))"
              />
              <label class="automation-search filter-search"
                ><Search :size="15" /><input
                  ref="searchField"
                  v-model="query"
                  type="search"
                  placeholder="搜索任务"
                  aria-label="搜索任务"
              /></label>
              <el-dropdown
                v-if="endedCount && filter !== 'active'"
                trigger="click"
                placement="bottom-end"
                @command="confirmRemoval()"
              >
                <button class="icon-button catalog-more" aria-label="任务列表更多操作" title="任务列表更多操作">
                  <Ellipsis :size="17" />
                </button>
                <template #dropdown
                  ><el-dropdown-menu><el-dropdown-item>清除已结束任务</el-dropdown-item></el-dropdown-menu></template
                >
              </el-dropdown>
            </div>
          </PageHeader>
          <ul v-if="rows.length" ref="listScroll" class="automation-rows list-scroll" aria-label="任务列表">
            <li v-for="task in rows" :key="task.id">
              <button
                class="automation-row"
                :class="{ inactive: task.status !== 'active' }"
                :aria-label="task.name"
                :data-task-id="task.id"
                @click="selectTask(task.id)"
              >
                <Clock :size="17" class="row-clock" /><span class="row-copy"
                  ><strong>{{ task.name }}</strong
                  ><span class="row-meta"
                    ><span v-if="task.status !== 'active'">{{ statuses[task.status] }}</span
                    ><span>{{ automationSummary(task) }}</span>
                    <span v-if="task.status === 'active' && nextTime(task)"
                      >下次
                      <time :datetime="nextTime(task)!.toISOString()">{{ formatDate(nextTime(task)!, task) }}</time>
                      <span class="relative-time">{{ relativeTime(nextTime(task)!) }}</span></span
                    >
                    <span v-else-if="task.status === 'active'">暂无后续时间</span>
                  </span></span
                >
              </button>
            </li>
          </ul>
          <div v-else class="automation-empty" role="status">
            <FileClock :size="58" :stroke-width="1" />
            <p>{{ emptyText }}</p>
            <el-button plain @click="create">手动创建</el-button>
          </div>
        </div>
      </div>

      <section
        v-else-if="selected"
        id="automation-detail"
        ref="detailPanel"
        tabindex="-1"
        class="automation-detail"
        aria-label="任务详情"
        @keydown.esc.stop="closeDetail"
      >
        <PageHeader :title="selected.name" :parent="{ label: '自动化任务', action: closeDetail }" />
        <div class="automation-detail-bar">
          <div class="automation-detail-tabs" role="tablist" aria-label="任务详情视图">
            <button
              v-for="tab in ['rule', 'runs'] as const"
              :id="'automation-tab-' + tab"
              :key="tab"
              role="tab"
              :aria-selected="detailTab === tab"
              :tabindex="detailTab === tab ? 0 : -1"
              aria-controls="automation-panel"
              @click="detailTab = tab"
              @keydown.right.prevent="switchDetailTab"
              @keydown.left.prevent="switchDetailTab"
            >
              {{ tab === 'rule' ? '规则' : '任务运行记录' }}
            </button>
          </div>
          <div class="automation-detail-actions">
            <button v-if="!editing" class="automation-edit-button" :disabled="busy" @click="edit">编辑</button>
            <button
              class="icon-button"
              :disabled="busy || editing || selected.status === 'ended'"
              :aria-label="selected.status === 'active' ? '暂停任务' : '恢复任务'"
              :title="selected.status === 'active' ? '暂停' : '恢复'"
              @click="pause"
            >
              <Pause v-if="selected.status === 'active'" :size="16" /><Play v-else :size="16" />
            </button>
            <el-dropdown
              trigger="click"
              placement="bottom-end"
              @command="$event === 'run' ? run() : confirmRemoval(selected)"
            >
              <button class="icon-button" :disabled="busy || editing" aria-label="任务更多操作" title="任务更多操作">
                <Ellipsis :size="17" />
              </button>
              <template #dropdown
                ><el-dropdown-menu
                  ><el-dropdown-item
                    command="run"
                    :disabled="
                      selected.status === 'ended' ||
                      ((selected.target === 'session' || (selected.sessionId && selected.target !== 'new_each')) &&
                        !linkedAvailable)
                    "
                    >模拟立即执行</el-dropdown-item
                  ><el-dropdown-item class="danger-action" command="delete">删除任务</el-dropdown-item></el-dropdown-menu
                ></template
              >
            </el-dropdown>
          </div>
        </div>
        <div
          id="automation-panel"
          class="automation-detail-body"
          role="tabpanel"
          :aria-labelledby="'automation-tab-' + detailTab"
        >
          <template v-if="detailTab === 'rule'">
            <template v-if="!editing">
              <p class="automation-next-run">
                {{ selected.status === 'active' ? '下次运行' : statuses[selected.status]
                }}<template v-if="nextSelected">
                  {{ formatDate(nextSelected, selected) }}
                  <span class="relative-time">{{ relativeTime(nextSelected) }}</span></template
                ><template v-else-if="selected.status === 'active'"> 暂无后续时间</template>
              </p>
              <p class="task-instruction">{{ selected.instruction }}</p>
              <div class="automation-rule-card">
                <div class="automation-rule-row">
                  <span>重复</span><span>{{ automationSummary(selected) }}</span>
                </div>
                <div class="automation-rule-row">
                  <span>执行位置</span><span>{{ targetLabel(selected) }}</span>
                </div>
                <div class="automation-rule-row">
                  <span>时区</span><span>{{ automationTimeZone(selected) }}</span>
                </div>
              </div>
              <p v-if="selected.frequency === 'custom'" class="automation-custom-text">{{ selected.customRule }}</p>
              <p v-if="selected.sessionId && !linkedAvailable" class="automation-notice" role="status">
                关联会话已归档或不可访问，可编辑执行位置。
              </p>
              <p v-if="busy" class="automation-notice" role="status">正在模拟投递，请稍后查看关联会话。</p>
            </template>
            <AutomationRuleFields
              v-else
              :model-value="draft"
              @update:model-value="updateDraft"
              :existing-session="selected.target === 'session'"
              :disabled="busy"
            />
            <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
            <el-button v-if="conflict" @click="edit">重新加载</el-button>
          </template>
          <template v-else>
            <div v-if="history.length" class="automation-runs" aria-label="任务运行记录">
              <section v-for="record in history" :key="record.id" class="automation-run">
                <Clock :size="16" />
                <div class="automation-run-body">
                  <div class="automation-run-heading">
                    <time :datetime="record.ranAt">{{ formatDate(record.ranAt, selected) }}</time><button
                      v-if="record.sessionId"
                      class="automation-session-link"
                      :disabled="
                        !platform.personalConversations.some((item) => item.id === record.sessionId && !item.archived)
                      "
                      @click="openSession(record.sessionId)"
                    >
                      打开运行会话 <ChevronRight :size="13" />
                    </button>
                  </div>
                  <span class="automation-run-status">{{
                    record.outcome === 'failed' ? '模拟投递失败' : '模拟运行记录'
                  }}</span>
                  <p
                    v-if="record.instruction"
                    class="automation-saved-instruction"
                    :class="{ expanded: expandedRuns.has(record.id) }"
                  >
                    {{ record.instruction }}
                  </p>
                  <p v-else class="automation-field-note">此历史记录未保存任务指令。</p>
                  <button
                    v-if="record.instruction && record.instruction.length > 90"
                    class="automation-expand"
                    :aria-expanded="expandedRuns.has(record.id)"
                    @click="expandedRuns.has(record.id) ? expandedRuns.delete(record.id) : expandedRuns.add(record.id)"
                  >
                    {{ expandedRuns.has(record.id) ? '收起' : '展开' }}
                  </button>
                  <p v-if="record.error" class="form-error">{{ record.error }}</p>
                </div>
              </section>
              <el-button v-if="selected.runs.length > historyLimit" plain @click="historyLimit += 20"
                >加载更多</el-button
              >
            </div>
            <div v-else class="automation-empty" role="status">
              <Clock :size="26" />
              <p>暂无运行记录</p>
            </div>
          </template>
        </div>
        <footer v-if="editing" class="automation-save-footer">
          <span>修改尚未保存</span><el-button @click="cancelEdit">取消</el-button
          ><el-button type="primary" :disabled="conflict" @click="save">保存</el-button>
        </footer>
        <footer v-else-if="selected.target !== 'new_each' || selected.sessionId" class="automation-session-footer">
          <span>{{ selected.target === 'new_each' ? '最近运行对话' : '关联对话' }}</span><button
            v-if="selected.sessionId"
            class="automation-session-link"
            :disabled="!linkedAvailable"
            @click="openSession(selected.sessionId)"
          >
            {{ linked?.title ?? '会话不可访问' }} <ChevronRight :size="14" /></button
          ><span v-else>待首次运行后创建</span>
        </footer>
      </section>
      <section v-else class="automation-detail" aria-label="任务不可用">
        <PageHeader title="任务不可用" :parent="{ label: '自动化任务', action: closeDetail }" />
        <div class="automation-empty" role="status">
          <FileClock :size="42" :stroke-width="1" />
          <p>任务已删除或当前账号无法访问。</p>
          <el-button @click="closeDetail">返回自动化任务</el-button>
        </div>
      </section>
    </div>
    <el-dialog
      v-model="creating"
      title="新建自动化任务"
      width="min(520px, calc(100vw - 32px))"
      :close-on-click-modal="false"
      :before-close="closeCreate"
    >
      <form id="automation-editor" @submit.prevent="save">
        <AutomationRuleFields :model-value="draft" @update:model-value="updateDraft" />
        <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
      </form>
      <template #footer
        ><el-button @click="closeCreate()">取消</el-button
        ><el-button type="primary" native-type="submit" form="automation-editor">保存</el-button></template
      >
    </el-dialog>
  </section>
</template>

<style scoped>
.automation-page {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  padding: 0;
  min-height: 0;
  height: 100%;
  overflow: hidden;
}
.automation-layout {
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.automation-list-pane {
  flex: 1;
  min-width: 0;
  display: flex;
  min-height: 0;
}
.automation-query {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-start;
  gap: 8px;
}
.automation-query :deep(.page-segments) {
  flex: none;
}
.automation-search {
  flex: 1 1 150px;
  min-width: 120px;
  max-width: 280px;
}
.catalog-more {
  width: 30px;
  height: 32px;
  border: 1px solid var(--line);
  border-radius: 7px;
}
.automation-create-label {
  display: inline-flex;
  gap: 5px;
  align-items: center;
}
.automation-create :deep(.el-button) {
  padding-inline: 10px;
  font-size: 13px;
}
.automation-rows {
  display: grid;
  gap: 2px;
  padding: 0;
  margin: var(--page-body-start) var(--page-control-inline) 16px;
  list-style: none;
}
.automation-row {
  display: flex;
  gap: 12px;
  align-items: center;
  width: 100%;
  min-height: 66px;
  padding: 11px 12px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: inherit;
  text-align: start;
}
.automation-row:hover {
  background: #f3f4f7;
}
.row-clock {
  flex: none;
  color: var(--muted);
}
.row-copy {
  display: grid;
  gap: 3px;
  min-width: 0;
}
.row-copy strong {
  font-size: 14px;
  font-weight: 500;
  overflow-wrap: anywhere;
}
.row-meta {
  display: flex;
  flex-wrap: wrap;
  column-gap: 12px;
  row-gap: 2px;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.6;
}
.relative-time {
  color: #9b9da5;
  white-space: nowrap;
}
.inactive .row-copy strong {
  color: var(--muted);
}
.automation-empty {
  display: flex;
  align-items: center;
  flex-direction: column;
  padding: 48px 20px;
  color: var(--muted);
  text-align: center;
}
.automation-empty svg {
  color: #a8b0c4;
}
.automation-empty p {
  margin: 12px 0 16px;
  font-size: 14px;
}
.automation-detail {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  outline: 0;
}
.automation-detail-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 48px;
  padding: 0 var(--page-control-inline);
  border-bottom: 1px solid var(--line);
}
.automation-detail-tabs {
  display: flex;
  align-self: stretch;
  gap: 24px;
  min-width: 0;
}
.automation-detail-tabs button {
  flex: none;
  position: relative;
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--muted);
  font-size: 13px;
}
.automation-detail-tabs button[aria-selected='true'] {
  color: var(--accent);
}
.automation-detail-tabs button[aria-selected='true']::after {
  content: '';
  position: absolute;
  bottom: -1px;
  height: 2px;
  left: 0;
  right: 0;
  background: var(--accent);
}
.automation-detail-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: none;
}
.automation-detail-actions .icon-button {
  width: 27px;
  height: 28px;
  padding: 0;
}
.automation-edit-button {
  padding: 3px 7px;
  border: 0;
  color: var(--muted);
  font-size: 12px;
  background: transparent;
}
.automation-detail-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: var(--page-title-padding-start) var(--page-control-inline);
}
.automation-next-run {
  color: var(--muted);
  font-size: 12px;
  line-height: 1.7;
  margin: 0 0 24px;
}
.task-instruction {
  margin: 0 0 28px;
  line-height: 1.75;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 14px;
}
.automation-notice {
  margin: 16px 0 0;
  padding: 10px 12px;
  background: #f5f6f8;
  border-radius: 7px;
  color: var(--muted);
  line-height: 1.6;
  font-size: 12px;
}
.automation-custom-text {
  font-size: 12px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: var(--muted);
}
.automation-session-footer,
.automation-save-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px var(--page-control-inline);
  border-top: 1px solid var(--line);
  font-size: 12px;
  color: var(--muted);
}
.automation-session-footer > :first-child {
  flex: none;
}
.automation-save-footer > span {
  flex: 1;
}
.automation-session-link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 0;
  border: 0;
  min-width: 0;
  max-width: 70%;
  background: transparent;
  color: var(--text);
  overflow-wrap: anywhere;
  text-align: end;
  font-size: 12px;
}
button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.automation-run {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 0 0 20px;
  margin: 0 0 20px;
  border-bottom: 1px solid var(--line);
}
.automation-run > svg {
  color: var(--muted);
  flex: none;
  margin-top: 4px;
}
.automation-run-body {
  min-width: 0;
  flex: 1;
}
.automation-run-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12px;
}
.automation-run-status {
  display: block;
  margin-top: 5px;
  font-size: 12px;
  color: var(--muted);
}
.automation-saved-instruction {
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  margin: 8px 0 0;
}
.automation-saved-instruction.expanded {
  display: block;
}
.automation-expand {
  border: 0;
  padding: 5px 0;
  color: var(--muted);
  background: transparent;
  font-size: 12px;
}
.form-error {
  color: #b03e35;
  font-size: 13px;
  line-height: 1.6;
  margin: 12px 0;
}
@container (max-width: 380px) {
  .automation-detail-bar {
    gap: 6px;
  }
  .automation-detail-tabs {
    gap: 14px;
  }
}
@media (pointer: coarse) {
  .automation-search input {
    font-size: 16px;
  }
}
</style>
