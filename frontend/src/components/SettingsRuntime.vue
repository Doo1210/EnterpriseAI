<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { Braces, Layers3, RefreshCw, RotateCcw } from 'lucide-vue-next'
import { enginePlugins } from '@/runtimePlugins'
import { defaultEngines, defaultParallelCalls, defaultStrategies, usePersonalSettings } from '@/stores/personalSettings'
import FilterTabs from './FilterTabs.vue'
import RuntimeNumber from './RuntimeNumber.vue'
import RuntimePluginSelect from './RuntimePluginSelect.vue'
import RuntimeStrategies from './RuntimeStrategies.vue'

const settings = usePersonalSettings()
const engines = computed(() => settings.current.engines)
const groups = [
  { value: 'engines', label: '运行引擎' },
  { value: 'strategies', label: '运行策略' },
] as const
const group = ref<typeof groups[number]['value']>('engines')
const activeCount = computed(() => Object.values(settings.current.strategies).filter(item => item.enabled).length)

async function restore() {
  const member = settings.current
  const target = group.value
  const label = target === 'engines' ? '运行引擎' : '运行策略'
  const accepted = await ElMessageBox.confirm('将重置「' + label + '」中的所有选项和参数。', '恢复默认设置？', {
    confirmButtonText: '恢复默认', cancelButtonText: '取消',
  }).then(() => true, () => false)
  if (!accepted || member !== settings.current) return
  if (target === 'engines') member.engines = defaultEngines()
  else member.strategies = defaultStrategies()
}
</script>

<template>
  <div class="runtime">
    <div class="runtime-toolbar">
      <FilterTabs v-model="group" label="运行时插件" :options="groups" />
      <span aria-live="polite">{{ group === 'engines' ? '每类单选' : '可同时开启 · 已开启 ' + activeCount + ' 项' }}</span>
      <button type="button" class="reset" @click="restore"><RotateCcw :size="14" />恢复默认</button>
    </div>
    <div v-if="group === 'engines'" class="runtime-list" :class="{ 'with-ptc': engines.toolRegistry === 'ptc' }">
      <div class="engine">
        <div class="engine-head">
          <span class="runtime-icon"><RefreshCw :size="18" /></span>
          <div>Agent Loop<small aria-live="polite">{{ enginePlugins.agentLoop[engines.agentLoop].hint }}</small></div>
          <RuntimePluginSelect v-model="engines.agentLoop" label="Agent Loop" :options="enginePlugins.agentLoop" />
        </div>
        <div v-if="engines.agentLoop === 'dsh-loop-engine'" class="runtime-fields">
          <div class="engine-choice">执行引擎
            <el-select v-model="engines.loopEngine.engine" aria-label="执行引擎" size="small">
              <el-option v-for="name in ['Codex', 'Claude Code', 'Kimi Code', 'Pi']" :key="name" :value="name" />
            </el-select>
          </div>
          <RuntimeNumber v-model="engines.loopEngine.engineContextWindow" label="上下文窗口" unit="Token" />
        </div>
        <div v-else class="runtime-fields">
          <RuntimeNumber v-model="engines.maxParallelToolCalls" label="工具并行调用数量" unit="1 为串行">
            <button v-if="engines.maxParallelToolCalls !== defaultParallelCalls" type="button" class="reset"
              aria-label="恢复默认并行数量" :title="'恢复默认值 ' + defaultParallelCalls"
              @click="engines.maxParallelToolCalls = defaultParallelCalls"><RotateCcw :size="14" /></button>
          </RuntimeNumber>
        </div>
      </div>
      <div class="engine">
        <div class="engine-head">
          <span class="runtime-icon"><Braces :size="19" /></span>
          <div>工具调用引擎<small>{{ enginePlugins.toolRegistry[engines.toolRegistry].hint }}</small></div>
          <RuntimePluginSelect v-model="engines.toolRegistry" label="工具调用引擎" :options="enginePlugins.toolRegistry" />
        </div>
        <div v-if="engines.toolRegistry === 'ptc'" class="runtime-fields">
          <RuntimeNumber v-model="engines.ptc.maxParallelSubCalls" label="并行子调用上限" />
          <RuntimeNumber v-model="engines.ptc.maxSubCallsPerMinute" label="每分钟子调用额度" />
        </div>
      </div>
      <div class="engine">
        <div class="engine-head">
          <span class="runtime-icon"><Layers3 :size="18" /></span>
          <div>上下文压缩引擎<small>{{ enginePlugins.compaction[engines.compaction].hint }}</small></div>
          <RuntimePluginSelect v-model="engines.compaction" label="上下文压缩引擎" :options="enginePlugins.compaction" />
        </div>
        <div v-if="engines.compaction === 'basic'" class="runtime-fields">
          <RuntimeNumber v-model="engines.basic.thresholdRatio" label="压缩触发比例" unit="%"
            :min="engines.basic.retainRatio + 1" :max="100" />
          <RuntimeNumber v-model="engines.basic.retainRatio" label="近期内容保留比例" unit="%"
            :max="engines.basic.thresholdRatio - 1" />
        </div>
        <div v-else-if="engines.compaction === 'dsh-compaction-instant'" class="runtime-fields">
          <RuntimeNumber v-model="engines.instant.thresholdRatio" label="压缩触发比例" unit="%" :max="100" />
          <RuntimeNumber v-model="engines.instant.retainTurns" label="优先保留最近对话" unit="轮" />
        </div>
        <div v-else class="runtime-fields">
          <RuntimeNumber v-model="engines.hypercompact.contextRatio" label="上下文触发比例" unit="%" :min="0" :max="100" />
          <RuntimeNumber v-model="engines.hypercompact.maxRequestKB" label="请求大小上限" unit="KB"
            :min="engines.hypercompact.targetRequestKB + 1" />
          <RuntimeNumber v-model="engines.hypercompact.targetRequestKB" label="压缩目标大小" unit="KB"
            :max="engines.hypercompact.maxRequestKB - 1" />
        </div>
      </div>
    </div>
    <RuntimeStrategies v-else class="runtime-list" />
  </div>
</template>

<style scoped>
.runtime { display: flex; flex-direction: column; height: 100%; }
.runtime-toolbar { display: flex; align-items: center; gap: 12px; margin-bottom: 6px; }
.runtime-toolbar > span { font-size: 12px; color: var(--muted); }
.reset {
  display: inline-flex; align-items: center; flex: none; gap: 5px; padding: 5px; border: 0;
  border-radius: 6px; font-size: 13px; color: var(--muted); background: transparent;
}
.runtime-toolbar .reset { margin-left: auto; }
.reset:hover { color: var(--text); background: var(--surface-hover); }
.runtime-list { min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.engine { padding: 14px 0; }
.engine + .engine { border-top: 1px solid var(--line); }
.engine:last-child { padding-bottom: 0; }
.engine-head { display: grid; grid-template-columns: auto minmax(0, 1fr) 202px; align-items: center; gap: 12px; font-weight: 600; line-height: 20px; }
.engine-choice { display: flex; justify-content: space-between; align-items: center; min-height: 32px; }
.engine-choice .el-select { width: 136px; }
.engine-head small { display: block; margin-top: 3px; font-size: 13px; color: var(--muted); font-weight: 400; line-height: 18px; }
.engine-head .el-select { min-width: 0; font-weight: 400; }
.runtime :deep(.runtime-icon) {
  display: grid; place-items: center; width: 34px; height: 34px; flex: none;
  border-radius: 10px; color: var(--muted); background: var(--surface-muted);
}
.engine .runtime-fields { margin-top: 9px; }
.runtime :deep(.runtime-fields) {
  display: grid; gap: 5px; margin-left: 46px; padding: 6px 12px; border-radius: 8px;
  background: #f7f8fb; font-size: 13px; line-height: 19px; color: var(--text-secondary);
}
@media (min-width: 701px) {
  .with-ptc .engine { padding-top: 7px; }
  .with-ptc .engine:not(:last-child) { padding-bottom: 7px; }
  .with-ptc .runtime-fields { margin-top: 4px; padding-block: 3px; gap: 0; }
}
@media (max-width: 700px) {
  .runtime-toolbar > span { display: none; }
  .engine-head { grid-template-columns: auto minmax(0, 1fr); gap: 8px 12px; }
  .engine-head .el-select { grid-column: 2; }
}
@media (max-width: 480px) {
  .runtime-toolbar { gap: 4px; }
  .runtime-toolbar :deep(.page-segment) { padding-inline: 8px; }
  .engine-head .el-select { grid-column: 1 / -1; }
  .runtime :deep(.runtime-fields) { margin-left: 0; padding-inline: 8px; }
}
</style>
