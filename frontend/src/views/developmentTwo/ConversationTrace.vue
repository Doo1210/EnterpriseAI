<script setup>
import { computed, ref, watch } from 'vue'
import { ArrowUpRight, ChevronDown, CircleAlert, CircleCheck, GitBranch, RotateCcw, X } from 'lucide-vue-next'
import FilterTabs from '@/components/FilterTabs.vue'
import { extensionMenuIcon, resourceIcons } from '@/resourceNavigation'
import { types } from './project.mjs'

const props = defineProps({ report: Object, prior:Object, assistantName: String, stale: Boolean, busy: Boolean })
const emit = defineEmits(['locate', 'retry', 'close', 'select', 'view'])
const icons = {
  assistant: resourceIcons.助理, skill: resourceIcons.技能, tool: resourceIcons.工具,
  flow: extensionMenuIcon('workflow'), plugin: resourceIcons.能力扩展,
}
const scroller = ref()
const collapsed = ref(new Set())
const paths = computed(() => props.report?.cases ?? [])
const selected = computed({
  get: () => path.value?.routeKey,
  set: key => emit('select', key),
})
const options = computed(() => paths.value.map((path, index) => ({
  value: path.routeKey,
  label: (path.title || '路径 ' + (index + 1)) + (path.needsValue ? ' · 待补充' : path.pass ? ' · 通过' : ' · 失败'),
})))
const path = computed(() => paths.value.find(c => c.routeKey===props.report.selectedRoute) || paths.value[0])
const priorPath = computed(() => props.prior?.cases.find(c => c.routeKey===path.value?.routeKey))
function outcome(c) {
  if (!c) return '未参与'
  if (c.needsValue) return '待补充'
  return c.pass ? c.actual : '失败'
}
const steps = computed(() => path.value?.steps ?? [])
const summary = computed(() => {
  if (props.report.unmatched) return '未匹配到能力'
  if (props.report.needsValue) return '等待补充信息'
  if (paths.value.length > 1) return paths.value.filter(p => p.pass).length + ' / ' + paths.value.length + ' 条路径通过'
  if (!props.report.pass) return '本轮未通过'
  return steps.value.length + ' 步完成'
})

// 失败时把出错的步骤和它收到的上游输出优先放在视野内。
watch(path, () => {
  const failure = steps.value.findIndex(step => step.error)
  collapsed.value = new Set(steps.value.flatMap((_, index) => index < failure - 1 ? [index] : []))
  if (scroller.value) scroller.value.scrollTop = 0
}, { immediate: true })

function toggle(index) {
  if (collapsed.value.has(index)) collapsed.value.delete(index)
  else collapsed.value.add(index)
}

function toggleAll() {
  collapsed.value = collapsed.value.size ? new Set() : new Set(steps.value.keys())
}
</script>

<template>
  <section class="conversation-trace" aria-label="调用过程" :aria-busy="busy">
    <header class="trace-bar">
      <GitBranch :size="15" />
      <strong>调用过程</strong>
      <small v-if="report">#{{ report.number }} · {{ new Date(report.time).toLocaleTimeString('zh-CN', { hour12:false }) }}</small>
      <button title="关闭调用过程" aria-label="关闭调用过程" @click="emit('close')"><X :size="16" /></button>
    </header>
    <div v-if="!report" class="trace-empty">
      <div>
        <GitBranch :size="23" />
        <strong>{{ busy ? '正在联调' : '等待第一条消息' }}</strong>
        <p v-if="!busy">向{{ assistantName ? '「' + assistantName + '」' : '项目助理' }}发送请求后，可在这里查看每一步的输入和输出。</p>
      </div>
    </div>
    <div v-else ref="scroller" class="trace-body">
      <div class="trace-summary">
        <strong role="status" :class="{ failed: !report.pass, neutral: report.unmatched, pending:report.needsValue }">
          <component :is="report.pass && !report.needsValue ? CircleCheck : CircleAlert" :size="16" />
          {{ summary }}
        </strong>
        <button v-if="steps.length > 1" @click="toggleAll">{{ collapsed.size ? '全部展开' : '全部收起' }}</button>
      </div>
      <p v-if="report.explanation" class="trace-explanation">{{ report.explanation }}</p>
      <FilterTabs v-if="paths.length > 1" v-model="selected" :options="options" label="调用路径" />
      <div v-if="prior" class="difference">
        <button @click="emit('view',prior.number)">第 {{ prior.number }} 轮<ArrowUpRight :size="12"/></button>
        <template v-if="path && outcome(path) !== outcome(priorPath)"><span>{{outcome(priorPath)}}</span> → <b>{{outcome(path)}}</b></template>
        <span v-else-if="path">本条路径结果未变</span>
        <span v-else>{{ prior.cases.length ? '本轮未匹配到原有路径' : '两轮均未匹配到能力' }}</span>
      </div>
      <p v-if="!steps.length" class="trace-request">{{ report.request }}</p>
      <button v-if="report.unmatched" class="configure" @click="emit('locate',{id:report.target, section:'skills'})">
        检查助理的技能配置 <ArrowUpRight :size="14"/>
      </button>
      <p v-if="path?.reason && !steps.some(step => step.result === path.reason)" class="trace-issue">{{ path.reason }}</p>
      <ol class="timeline" aria-label="调用步骤">
        <li v-for="(step, index) in steps" :key="index" :class="{ failed: step.error && !path.needsValue }">
          <span class="marker" :class="step.kind"><component :is="icons[step.kind]" :size="14" /></span>
          <div class="step-body">
            <div class="step-header">
              <button class="step-name" :aria-expanded="!collapsed.has(index)" @click="toggle(index)">
                <strong>{{ step.name }}</strong>
                <small>{{ step.library ? '资源库' : '' }}{{ types[step.kind] }}</small>
                <ChevronDown :size="13" />
              </button>
              <button v-if="step.id" class="configure" :aria-label="'配置' + step.name"
                :title="step.library ? '在助理配置中查看引用' : '打开' + step.name + '配置'" @click="emit('locate', step)">
                配置<ArrowUpRight :size="13" />
              </button>
            </div>
            <dl v-if="!collapsed.has(index)">
              <dt>输入</dt><dd>{{ step.input === '' ? '（空）' : step.input }}</dd>
              <dt>{{ step.error && !path.needsValue ? '失败' : '输出' }}</dt><dd>{{ step.result === '' ? '（空）' : step.result }}</dd>
            </dl>
            <p v-else class="preview">{{ step.result }}</p>
          </div>
        </li>
      </ol>
    </div>
    <footer>
      <small v-if="stale" class="stale" role="status"><CircleAlert :size="14" />配置已变更，显示上次结果</small>
      <small v-else>本地模拟 · 未调用外部服务</small>
      <button v-if="report" :disabled="busy" aria-label="重试本轮" title="按当前草稿重新发送本轮请求" @click="emit('retry')">
        <RotateCcw :size="14" />重试本轮
      </button>
    </footer>
  </section>
</template>

<style scoped>
.conversation-trace {
  display:flex; flex:1; flex-direction:column; height:100%; min-width:0; min-height:0; overflow:hidden;
  font-size:13px; line-height:1.55; overflow-wrap:anywhere; background:var(--surface); color:var(--text);
  container-type:inline-size;
}
.trace-bar, .trace-summary, .step-header, button, .trace-summary strong, footer, .stale { display:flex; align-items:center; gap:6px }
button {
  border:none; border-radius:5px; background:none; color:var(--muted); font:inherit; font-size:12px;
  text-align:left; min-height:26px; padding:2px 5px; cursor:pointer;
}
button:hover:not(:disabled) { color:var(--accent); background:var(--surface-hover) }
button:disabled { opacity:.55; cursor:default }
strong { font-weight:600 }
small { color:var(--muted); font-size:11.5px }
svg { flex:none }
p, ol, dl, dd { margin:0 }
.trace-bar { flex:none; height:var(--studio-row); padding:0 10px 0 16px; border-bottom:1px solid var(--line); gap:8px }
.trace-bar > svg { color:var(--accent) }
.trace-bar small { font-variant-numeric:tabular-nums }
.trace-bar button, .trace-summary button { margin-left:auto }
.trace-empty, .trace-body { flex:1; min-height:0; overflow:auto; padding:14px 16px }
.trace-empty { display:flex; text-align:center }
.trace-empty div { margin:auto; max-width:230px }
.trace-empty svg { display:block; margin:0 auto 12px; color:var(--accent); padding:11px; border-radius:14px; background:var(--soft); box-sizing:content-box }
.trace-empty strong { font-size:14px }
.trace-empty p { color:var(--muted); margin-top:6px; line-height:1.7 }
.trace-summary strong { color:#137655 }
.trace-summary strong.failed { color:var(--palette-red) }
.trace-summary strong.neutral { color:var(--muted) }
.trace-summary strong.pending { color:#98531c }
.difference { display:flex; flex-wrap:wrap; align-items:center; gap:6px; padding:5px 9px; margin-top:10px; border-radius:7px; color:var(--muted); background:var(--soft); font-size:12px }
.difference button { color:var(--accent); padding:0; gap:3px }
.difference b { color:var(--text-secondary); font-weight:600 }
.trace-explanation, .trace-request { margin-top:5px; color:var(--muted); font-size:12.5px; line-height:1.65 }
.trace-request { color:var(--text-secondary); white-space:pre-wrap }
.trace-issue, .failed dl { background:#fff3f1; color:#aa3428 }
.trace-issue { padding:8px 10px; margin-top:9px; border-radius:6px }
.trace-body :deep(.page-segments) { margin-top:12px }
.trace-body :deep(.page-segment) { font-size:12px; padding:4px 8px }
.timeline { padding:0; list-style:none; margin-top:16px }
.timeline li { display:flex; position:relative; align-items:flex-start; gap:10px }
.timeline li:not(:last-child)::before { position:absolute; content:''; top:29px; left:12px; bottom:3px; width:1px; background:var(--line) }
.marker { display:grid; place-items:center; flex:none; width:25px; height:25px; border-radius:50%; color:var(--accent); background:color-mix(in srgb,currentColor 9%,white) }
.marker.skill { color:#188476 }
.marker.tool { color:#a46714 }
.marker.flow { color:#2873bc }
.marker.plugin { color:#8962be }
.step-body { flex:1; min-width:0; padding-bottom:16px }
.step-name { flex:1; min-width:0; padding:0; font-size:13px; color:var(--text) }
.step-name strong { min-width:0; overflow-wrap:anywhere }
.step-name small, .configure { flex:none; white-space:nowrap }
.step-name svg { color:var(--hint) }
.step-name[aria-expanded=false] svg { transform:rotate(-90deg) }
.configure { color:var(--accent); gap:2px }
dl {
  display:grid; grid-template-columns:auto minmax(0,1fr); gap:4px 10px; margin-top:4px; padding:7px 10px;
  border-radius:7px; background:var(--surface-subtle); color:var(--text-secondary); font-size:12.5px;
}
dt { color:var(--muted); font-size:12px }
dd { white-space:pre-wrap; overflow-wrap:anywhere; max-height:180px; overflow:auto }
.preview { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--muted); font-size:12px; margin-top:3px }
.failed :is(.marker, .step-name, .preview, dt:last-of-type) { color:var(--palette-red) }
.failed dd:first-of-type { color:var(--text-secondary) }
footer { flex:none; justify-content:space-between; padding:8px 16px; border-top:1px solid var(--line) }
footer button { flex:none; background:var(--soft); color:var(--accent); font-weight:550; padding:5px 10px; border-radius:6px }
.stale { color:#98531c }
@container (max-width: 340px) {
  .trace-bar, .trace-body, footer { padding-inline:10px }
  .step-name { gap:4px }
  .step-name small { white-space:normal; max-width:58px }
  .timeline li { gap:7px }
  dl { padding:6px 8px; gap:4px 7px }
}
</style>
