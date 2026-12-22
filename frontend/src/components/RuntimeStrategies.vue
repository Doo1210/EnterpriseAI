<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElSwitch } from 'element-plus'
import { Brain, ChevronDown, ClipboardCheck, FileInput, ListChecks, Route, ShieldCheck } from 'lucide-vue-next'
import { strategyPlugins, type RuntimePlugin } from '@/runtimePlugins'
import { usePersonalSettings } from '@/stores/personalSettings'
import { usePlatformStore } from '@/stores/platform'
import RuntimeNumber from './RuntimeNumber.vue'
import RuntimePluginSelect from './RuntimePluginSelect.vue'

const settings = usePersonalSettings()
const platform = usePlatformStore()
const strategies = computed(() => settings.current.strategies)
const routing = computed(() => strategies.value.routing)
const submodel = computed(() => routing.value.submodel)
const available = computed(() => platform.availableComposerModels)
const allowed = computed(() => available.value.filter(model => routing.value.allowedModels.includes(model.id)))
const rows = [
  { key: 'planning', title: '任务规划', icon: ListChecks },
  { key: 'review', title: '任务自检', icon: ClipboardCheck },
  { key: 'context', title: '上下文注入', icon: FileInput },
  { key: 'memory', title: '长期记忆', icon: Brain },
  { key: 'routing', title: '模型路由', icon: Route },
  { key: 'guard', title: '循环保护', icon: ShieldCheck },
] as const
type Strategy = typeof rows[number]['key']
const panels = computed(() => rows.map(row => {
  const options: Record<string, RuntimePlugin> = strategyPlugins[row.key]
  return { ...row, options, selected: options[strategies.value[row.key].plugin] }
}))
const expanded = ref<Strategy>()

const list = ref<HTMLElement>()
function expand(key: Strategy) {
  expanded.value = expanded.value === key ? undefined : key
}
watch(() => panels.value.find(row => row.key === expanded.value)?.selected, selected => {
  if (selected) list.value?.querySelector('.strategy.is-expanded')?.scrollIntoView({ block: 'start' })
}, { flush: 'post' })

// The prototype uses member-visible model IDs in place of provider/model pairs.
function setAllowed(ids: string[]) {
  const route = routing.value
  route.allowedModels = ids
  if (!ids.includes(route.defaultModel)) route.defaultModel = ''
  if (!ids.length && route.plugin === 'subagent') route.enabled = false
}
function setExecutors(ids: string[]) {
  submodel.value.executors = ids
  if (!ids.length && routing.value.plugin === 'dsh-submodel') routing.value.enabled = false
}
watch(available, models => {
  const permitted = (id: string) => models.some(model => model.id === id)
  setAllowed(routing.value.allowedModels.filter(permitted))
  setExecutors(submodel.value.executors.filter(permitted))
  submodel.value.experts = submodel.value.experts.filter(permitted)
}, { immediate: true })

function toggle(key: Strategy, enabled: boolean) {
  if (key === 'routing' && enabled) {
    const model = platform.resolveComposerModel()
    if (!model) return
    if (routing.value.plugin === 'subagent' && !allowed.value.length) setAllowed([model.id])
    if (routing.value.plugin === 'dsh-submodel' && !submodel.value.executors.length) setExecutors([model.id])
  }
  strategies.value[key].enabled = enabled
}
watch(() => routing.value.plugin, () => {
  if (routing.value.enabled) toggle('routing', true)
})
</script>

<template>
  <div ref="list">
    <div v-for="row in panels" :key="row.key" class="strategy" :class="{ 'is-expanded': expanded === row.key }">
      <div class="strategy-head">
        <button type="button" :aria-expanded="expanded === row.key" :aria-label="row.title + '参数'"
          :aria-description="row.selected.name + '，' + row.selected.hint" @click="expand(row.key)">
          <span class="runtime-icon"><component :is="row.icon" :size="18" /></span>
          <span class="strategy-info">
            <span class="strategy-label">{{ row.title }}<span>{{ row.selected.name }}</span></span>
            <small>{{ row.key === 'routing' && !available.length ? '暂无可用对话模型' : row.selected.hint }}</small>
          </span>
          <ChevronDown class="chevron" :size="16" />
        </button>
        <ElSwitch :model-value="strategies[row.key].enabled" :aria-label="row.title"
          :disabled="row.key === 'routing' && !available.length"
          @change="toggle(row.key, $event === true)" />
      </div>
      <div v-if="expanded === row.key" class="runtime-fields" role="group" :aria-label="row.title + '参数'">
        <div v-if="Object.keys(row.options).length > 1" class="model-row">
          使用插件
          <RuntimePluginSelect v-model="strategies[row.key].plugin" :label="row.title + '插件'" :options="row.options" />
        </div>
        <template v-if="row.key === 'planning'">
          <div class="toggle">允许多项待办同时进行
            <ElSwitch v-model="strategies.planning.allowParallelInProgress" aria-label="允许多项待办同时进行" />
          </div>
          <div class="toggle">提醒更新待办进度
            <ElSwitch v-model="strategies.planning.reminder.enabled" aria-label="提醒更新待办进度" />
          </div>
          <RuntimeNumber v-if="strategies.planning.reminder.enabled" v-model="strategies.planning.reminder.intervalSteps"
            label="提醒间隔" unit="步" />
        </template>
        <template v-else-if="row.key === 'review' && strategies.review.plugin === 'dsh-autopilot'">
          <RuntimeNumber v-model="strategies.review.autopilot.maxRounds" label="执行轮数上限" />
          <RuntimeNumber v-model="strategies.review.autopilot.maxEvaluations" label="验收次数上限" />
          <RuntimeNumber v-model="strategies.review.autopilot.maxRepairAttempts" label="修复次数上限" />
        </template>
        <template v-else-if="row.key === 'review'">
          <RuntimeNumber v-model="strategies.review.defaultMaxGoalRounds" label="目标推进上限" unit="轮"
            :min="strategies.review.blockedAfterConsecutiveRounds" />
          <RuntimeNumber v-model="strategies.review.blockedAfterConsecutiveRounds" label="连续受阻判定" unit="轮"
            :max="strategies.review.defaultMaxGoalRounds" />
        </template>
        <template v-else-if="row.key === 'context' && strategies.context.plugin === 'dsh-baize-rules'">
          <div class="model-row">
            新规则适用范围
            <el-select v-model="strategies.context.baize.scope" aria-label="新规则适用范围">
              <el-option label="当前会话" value="session" />
              <el-option label="当前项目" value="project" />
              <el-option label="全局" value="global" />
            </el-select>
          </div>
          <RuntimeNumber v-model="strategies.context.baize.maxKiB" label="规则内容上限" unit="KiB" />
          <RuntimeNumber v-model="strategies.context.baize.refreshAfterSteps" label="规则刷新间隔" unit="步" :min="0" />
          <small>间隔为 0 时，仅在规则变化时更新。</small>
        </template>
        <template v-else-if="row.key === 'context'">
          <RuntimeNumber v-model="strategies.context.maxKiB" label="项目指令上限" unit="KiB" />
          <RuntimeNumber v-model="strategies.context.refreshMinutes" label="时间刷新间隔" unit="分钟" :min="0" />
          <small>间隔为 0 时，每个可注入的步骤都会更新时间。</small>
        </template>
        <template v-else-if="row.key === 'memory' && strategies.memory.plugin === 'dsh-memory'">
          <div class="toggle">自动注入记忆
            <ElSwitch v-model="strategies.memory.dshMemory.autoInject" aria-label="自动注入记忆" />
          </div>
          <template v-if="strategies.memory.dshMemory.autoInject">
            <RuntimeNumber v-model="strategies.memory.dshMemory.maxRecentMemories" label="近期记忆条数" />
            <RuntimeNumber v-model="strategies.memory.dshMemory.maxRelevantMemories" label="相关记忆条数" />
            <RuntimeNumber v-model="strategies.memory.dshMemory.refreshEveryTurns" label="记忆刷新间隔" unit="轮" />
          </template>
        </template>
        <template v-else-if="row.key === 'memory'">
          <div class="toggle">自动整理记忆
            <ElSwitch v-model="strategies.memory.automaticMaintenance" aria-label="自动整理记忆" />
          </div>
          <RuntimeNumber v-model="strategies.memory.recallLimit" label="每次检索条数" :max="10" />
          <RuntimeNumber v-model="strategies.memory.recallMaximumCharacters" label="检索字符上限" :min="1000" :max="48000" />
        </template>
        <template v-else-if="row.key === 'routing' && routing.plugin === 'dsh-submodel'">
          <div class="model-row">
            执行模型
            <el-select :model-value="submodel.executors" aria-label="执行模型" multiple collapse-tags collapse-tags-tooltip
              :disabled="!available.length" placeholder="按优先顺序选择模型" @change="setExecutors">
              <el-option v-for="model in available" :key="model.id" :value="model.id" :label="model.name" />
            </el-select>
          </div>
          <div class="model-row">
            专家模型
            <el-select v-model="submodel.experts" aria-label="专家模型" multiple collapse-tags collapse-tags-tooltip
              :disabled="!available.length" placeholder="为专业任务选择模型">
              <el-option v-for="model in available" :key="model.id" :value="model.id" :label="model.name" />
            </el-select>
          </div>
          <RuntimeNumber v-model="submodel.maxRetries" label="自动改派次数上限" :min="0" :max="2" />
          <small>遇到可重试的失败时，按选择顺序改派给同组下一模型。设为 0 时关闭自动改派。</small>
        </template>
        <template v-else-if="row.key === 'routing'">
          <div class="model-row">
            可选模型
            <el-select :model-value="routing.allowedModels" aria-label="可选模型" multiple collapse-tags collapse-tags-tooltip
              :disabled="!available.length" placeholder="选择子 Agent 可用的模型" @change="setAllowed">
              <el-option v-for="model in available" :key="model.id" :value="model.id" :label="model.name" />
            </el-select>
          </div>
          <div class="model-row">
            子 Agent 默认模型
            <el-select v-model="routing.defaultModel" aria-label="子 Agent 默认模型" :disabled="!allowed.length"
              :empty-values="[null, undefined]">
              <el-option value="" label="跟随主会话" />
              <el-option v-for="model in allowed" :key="model.id" :value="model.id" :label="model.name" />
            </el-select>
          </div>
          <small>首次开启时预选本人默认或首个可用模型。移除全部可选模型会关闭路由。</small>
        </template>
        <template v-else-if="strategies.guard.plugin === 'dsh-agent-loop-guard'">
          <RuntimeNumber v-model="strategies.guard.loopGuard.maxToolAttemptsPerTurn" label="单轮无进展尝试上限" :min="0" />
          <RuntimeNumber v-model="strategies.guard.loopGuard.maxCallsPerRepeatGroup" label="同组重复调用上限" />
          <RuntimeNumber v-model="strategies.guard.loopGuard.maxOscillationRepeats" label="交替调用循环上限" />
          <RuntimeNumber v-model="strategies.guard.loopGuard.maxRepeatedAssistantLines" label="连续重复输出行数上限" />
        </template>
        <template v-else>
          <RuntimeNumber v-for="(_, i) in strategies.guard.thresholds" :key="i" v-model="strategies.guard.thresholds[i]"
            :label="['首次提醒', '第二次提醒', '第三次提醒'][i]" unit="次"
            :min="i ? strategies.guard.thresholds[i - 1] + 1 : 2"
            :max="i < 2 ? strategies.guard.thresholds[i + 1] - 1 : Number.MAX_SAFE_INTEGER" />
          <RuntimeNumber v-model="strategies.guard.argumentsPreviewChars" label="参数预览字符上限" />
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.strategy + .strategy { border-top: 1px solid var(--line); }
.strategy-head, .strategy-head button, .toggle { display: flex; align-items: center; gap: 12px; }
.strategy-head button {
  text-align: left; flex: 1; min-width: 0; padding: 9px 0; border: none; background: none;
  font-weight: 600; line-height: 20px; color: var(--text); outline-offset: -2px;
}
.strategy-head button:hover, .strategy-head button:hover .chevron { color: var(--accent); }
.strategy-info { min-width: 0; }
.strategy-label { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 10px; }
.strategy-label > span { color: var(--muted); font-size: 12px; line-height: 16px; font-weight: 400; }
small { display: block; font-size: 12px; font-weight: 400; line-height: 18px; color: var(--muted); }
.strategy-head small { font-size: 13px; margin-top: 2px; }
.chevron { margin-left: auto; flex: none; color: var(--muted); }
button[aria-expanded="true"] .chevron { transform: rotate(180deg); color: var(--accent); }
.runtime-fields { margin-bottom: 10px; }
.toggle { justify-content: space-between; }
.model-row { display: grid; grid-template-columns: 124px minmax(0, 1fr); align-items: center; gap: 6px; padding: 2px 0; }
@media (max-width: 520px) {
  .model-row { grid-template-columns: minmax(0, 1fr); }
  .strategy-head, .strategy-head button { gap: 8px; }
}
</style>
