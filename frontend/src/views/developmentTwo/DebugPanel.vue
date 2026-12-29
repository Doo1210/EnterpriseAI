<script setup>
import { computed, ref, watch, nextTick } from 'vue'
import { ArrowUpRight, Check, ChevronDown, CircleAlert, CircleCheck, FlaskConical, History,
  Network, Play, RotateCcw, Settings2, X } from 'lucide-vue-next'
import { dependencies } from './objects.mjs'
import FilterTabs from '@/components/FilterTabs.vue'
import DebugScope from './DebugScope.vue'
import { capabilityKey, planFor } from './debugPlan.mjs'
import { types } from './project.mjs'
import { inferEntry, unitLabels } from './debug.mjs'

const props = defineProps({ runner:Object, debug:Object, pool:Array, icons:Object, process:Boolean })
const emit = defineEmits(['open','view','setup','restore','mode'])
const { context, form, result, changed, selected, start, reset } = props.runner
const history = ref(false)
const plan = computed(() => planFor(context.value, form.value))
const suiteMode = computed({
  get: () => props.debug.custom ? 'custom' : 'cards',
  set: value => { props.debug.custom = value==='custom' },
})
const suites = [{value:'cards',label:'送审样例'},{value:'custom',label:'自由联调'}]
const info = computed(() => context.value?.root)
const single = computed(() => props.debug.mode === 'unit')
const sample = computed(() => result.value?.cases[selected.value])
const last = computed(() => sample.value?.steps.at(-1))
const related = computed(() => {
  if (!single.value || !info.value || props.process) return
  const id = inferEntry(info.value,props.pool,props.debug.entry)
  const root = props.pool.find(o => o.id === id)
  return dependencies(root,props.pool).length > 1 ? root : null
})
watch(() => props.debug.sequence, async () => {
  history.value = false
  await nextTick()
  scrollBox.value?.querySelector('.conclusion')?.scrollIntoView({block:'nearest'})
})
const expanded = ref(-1)
const scrollBox = ref()
const inputs = {
  assistant:['测试消息','预览本轮消息、人格和能力范围。不会调用模型或资源。'],
  skill:['测试请求','按触发词检查是否命中。留空触发词时按手动调用测试。'],
  tool:['输入值','使用本地处理规则计算输出。'],
  flow:['模拟判断值','跳过上游调用，用手工输入验证条件分支。'],
  plugin:['模拟对象标识','检查入口位置、传入字段和挂载范围。'],
}
const inputSpec = computed(() => {
  if (!single.value && props.process) return ['实测值（mm）','按目标值 10 mm 计算偏差。可指定技能、工具和工作流。']
  if (!single.value && plan.value?.manual) return ['联调输入','按本次选择运行。依赖工具自动带入，可单独指定测试值。']
  if (!single.value && plan.value) return ['联调输入','按触发词匹配技能，优先推荐使用同一工具的工作流。']
  if (!single.value) return ['联调输入','从入口开始，按当前草稿的引用检查并试算。']
  if (info.value.kind === 'tool' && props.process) return ['实测值（mm）','计算实测值与目标值的绝对偏差。']
  return inputs[info.value.kind]
})
const summary = computed(() => {
  if (!result.value) return ''
  if (result.value.cases.length>1) return result.value.hits+' / '+result.value.cases.length+' 通过'
  if (!result.value.pass) return '检查未通过'
  return single.value?'单独调试通过':'试运行通过'
})
watch(selected, () => { expanded.value = -1 })
watch([() => context.value?.key, () => result.value?.number], () => {
  expanded.value = -1
  if (scrollBox.value) scrollBox.value.scrollTop = 0
})
function requestMode(mode) { history.value=false; emit('mode',mode) }
function restore(report) { history.value=false; emit('restore',report) }
const time = t => new Date(t).toLocaleTimeString('zh-CN',{hour12:false})
</script>

<template>
  <section class="debug-panel" aria-label="开发调试">
    <div class="debug-bar">
      <div class="modes" role="group" aria-label="调试范围">
        <button :aria-pressed="single" @click="requestMode('unit')"><FlaskConical/>单独调试</button>
        <button :aria-pressed="!single" @click="requestMode('joint')"><Network/>项目联调</button>
      </div>
      <button class="icon" :title="history?'返回调试':'调试记录'" :aria-label="history?'返回调试':'调试记录'" @click="history=!history">
        <component :is="history?X:History"/>
      </button>
    </div>
    <div v-if="history" class="scroll">
      <h3>最近调试</h3>
      <p>保留本项目最近 15 次记录。打开记录会恢复测试输入，不会覆盖对象配置。</p>
      <button v-for="r in debug.history" :key="r.number" class="history-row" @click="restore(r)">
        <component :is="r.pass?CircleCheck:CircleAlert" :class="r.pass?'ok':'bad'"/>
        <span><b>{{r.name}}</b><small v-if="r.routeNames?.length">{{r.routeNames.join(' · ')}}</small><small>{{r.isUnit?'单独调试':r.custom?'自由联调':'项目联调'}} · {{r.hits}} / {{r.cases.length}} 通过</small></span>
        <small>{{time(r.time)}}</small><ArrowUpRight/>
      </button>
      <p v-if="!debug.history.length">还没有调试记录。</p>
    </div>
    <div v-else-if="!info" class="scroll">
      <p>{{pool.length?'先打开要调试的对象。':'先创建一个开发对象。'}}</p>
      <button class="link" @click="emit('view')">{{pool.length?'选择对象':'新建对象'}}<ArrowUpRight/></button>
    </div>
    <div v-else ref="scrollBox" class="scroll">
      <header class="subject">
        <component :is="icons[info.kind]" />
        <b>{{context.suite?'工艺卡送审':info.name}}</b>
        <span v-if="single" class="badge">{{unitLabels[info.kind]}}</span>
        <button v-else class="link" @click="emit('setup')"><Settings2/>联调配置</button>
      </header>
      <FilterTabs v-if="process&&!single" v-model="suiteMode" :options="suites" label="联调场景"/>
      <template v-if="context.suite">
        <p>运行四张工艺卡，检查缺值处理和阈值两侧的审批路径。</p>
      </template>
      <template v-else>
        <label v-if="!single&&!process">运行入口
          <select v-model="debug.entry" aria-label="联调入口">
            <option v-for="o in pool" :key="o.id" :value="o.id">{{o.name}} · {{types[o.kind]}}</option>
          </select>
        </label>
        <p>{{inputSpec[1]}}</p>
        <label v-if="single&&process&&info.kind==='tool'">目标值（mm）<input v-model="form.target" aria-label="目标值" inputmode="decimal" @keydown.enter="start"/></label>
        <label>
          {{inputSpec[0]}}
          <textarea v-if="single && ['skill','assistant'].includes(info.kind)" v-model="form.value" aria-label="调试输入" rows="2"></textarea>
          <input v-else v-model="form.value" aria-label="调试输入" placeholder="输入测试值" @keydown.enter="start"/>
        </label>
        <DebugScope v-if="plan" :key="context.key" :context="context" :form="form" :plan="plan" :icons="icons" @open="emit('open',$event)"/>
        <template v-if="plan?.flows.length>1">
          <label v-for="o in plan.flows.filter(o=>!o.library)" :key="o.id" class="expected">
            <span>{{o.name}}</span>
            <input v-model="form.expectations[capabilityKey(o)]" :aria-label="o.name+' 期望输出'" placeholder="期望输出（选填）" @keydown.enter="start"/>
          </label>
        </template>
        <label v-else-if="(!single || info.kind!=='assistant') && !plan?.flows[0]?.library" class="expected">
          期望输出
          <input v-model="form.expected" aria-label="期望输出" :placeholder="info.kind==='skill'?'选填，命中或未命中':'选填，与实际值比较'" @keydown.enter="start"/>
        </label>
      </template>
      <div v-if="!single&&!plan" class="links">
        <button v-for="o in context.nodes" :key="o.id" :title="'打开'+o.name" @click="emit('open',o)"><component :is="icons[o.kind]"/>{{o.name}}</button>
      </div>
      <div class="actions">
        <button class="execute" aria-label="执行调试" @click="start">
          <Play fill="currentColor"/>{{result?'重新运行':context.suite?'运行全部样例':single?'开始调试':'开始联调'}}
        </button>
        <button v-if="!context.suite" class="icon" title="恢复示例输入" aria-label="恢复示例输入" @click="reset"><RotateCcw/></button>
      </div>
      <div v-if="result && sample" class="result" aria-live="polite">
        <div v-if="changed" class="outdated"><CircleAlert/>输入或配置已变更，以下是上次结果。</div>
        <header class="line" :class="changed?'historical':result.pass?'ok':'bad'">
          <component :is="result.pass?CircleCheck:CircleAlert"/><b>{{summary}}</b>
          <small>#{{result.number}} · {{time(result.time)}}</small>
        </header>
        <div v-if="result.cases.length>1" class="cases" :class="{routes:!context.suite}">
          <button v-for="(c,i) in result.cases" :key="i" :title="c.title" :aria-label="c.title" :aria-pressed="selected===i" @click="selected=i">
            <component :is="c.pass?Check:CircleAlert" :class="c.pass?'ok':'bad'"/><span>{{context.suite?c.title.slice(-1):c.title}}<small v-if="c.library"> 资源库</small><small v-if="!context.suite" class="outcome">{{c.pass?c.actual:'未通过'}}</small></span>
          </button>
        </div>
        <div class="conclusion" :class="{problem:!sample.pass}">
          <div v-if="sample.pass"><small>{{sample.title||'实际输出'}}</small><b>{{sample.actual}}</b></div>
          <span v-else>{{sample.reason}}</span>
          <button v-if="!single && !plan && context.nodes.length===1" class="issueRow" @click="emit('open',info);requestMode('unit')">单独调试此对象 <ArrowUpRight/></button>
          <button v-else-if="!sample.pass" class="issueRow" @click="emit('open',last)">定位到{{last.name}} <ArrowUpRight/></button>
        </div>
        <button v-if="related" class="link reuse" @click="runner.linkInput()"><Network/>用此输入从「{{related.name}}」联调</button>
        <h3>{{single?'调试详情':'执行过程'}}</h3>
        <div v-for="(s,i) in sample.steps" :key="i" class="step" :class="{last:i===sample.steps.length-1}">
          <span class="dot" :class="{failed:s.error || (!sample.pass && s===last)}">{{i+1}}</span>
          <div class="body">
            <div class="line">
              <strong v-if="single" class="step-title">{{s.name}}</strong>
              <button v-else class="step-title" :aria-expanded="expanded===i" @click="expanded=expanded===i?-1:i">
                {{s.name}}<ChevronDown :class="{reverse:expanded===i}"/>
              </button>
              <small v-if="s.library">资源库</small>
              <button class="link" :aria-label="'定位'+s.name" title="打开配置" @click="emit('open',s)"><ArrowUpRight/></button>
            </div>
            <p v-if="single || expanded===i" class="in">输入　{{s.input || '空值'}}</p>
            <p :class="{bad:s.error}">{{s.result}}</p>
          </div>
        </div>
      </div>
    </div>
    <footer>本地模拟 · 使用当前草稿 · 无业务写入</footer>
  </section>
</template>

<style scoped>
.debug-panel { display:flex;flex:1;flex-direction:column;min-height:0;min-width:0;color:var(--text);background:var(--surface);font-size:13px;line-height:1.55;overflow-wrap:anywhere }
.debug-panel :is(button,input,select,textarea) { font:inherit;color:inherit;min-width:0 }
.debug-panel button,.line,.debug-bar,.modes,.subject,.actions,.cases,.links,.outdated,.step { display:flex;align-items:center;gap:6px }
.debug-panel button { background:none;border:none;padding:0;justify-content:center;text-align:left;border-radius:6px }
.debug-panel button:hover { color:var(--accent);background:var(--surface-muted) }
.debug-panel svg { width:15px;height:15px;flex:none }
.debug-bar { padding:14px 16px 10px;gap:10px }
.modes { flex:1;background:var(--surface-muted);padding:3px;border-radius:8px;gap:2px }
.modes button { min-height:31px;flex:1;font-size:12.5px;color:var(--muted) }
.modes button[aria-pressed=true]{background:var(--surface);box-shadow:0 1px 4px #1328501a;font-weight:600;color:var(--accent)}
.debug-panel button.icon { color:var(--muted);width:30px;height:30px;flex:none }
.scroll { overflow:auto;min-height:0;flex:1;padding:8px 18px 24px }
.subject { gap:8px;font-size:14px;margin:0 0 9px }
.subject>svg { color:var(--accent);width:17px;height:17px }
.subject>b,.line b,.step-title { font-weight:600 }
.badge,.subject .link,.line>small,.history-row>small,.step .link { margin-left:auto;flex:none }
.badge { font-size:11px;background:var(--soft);color:var(--accent);border-radius:5px;padding:2px 7px }
p,small,footer { color:var(--muted) }
p { margin:5px 0 12px;font-size:12.5px;white-space:pre-line }
label { display:grid;gap:6px;margin:11px 0;font-size:12.5px }
.debug-panel label :is(input,textarea,select){ width:100%;border:1px solid var(--line-strong);border-radius:7px;padding:7px 9px;background:white;color:var(--text);font-size:13px;resize:vertical }
.expected { grid-template-columns:auto minmax(0,1fr);align-items:center;gap:12px;color:var(--text-secondary) }
.links {flex-wrap:wrap;gap:5px;margin-bottom:14px}
.links button {padding:3px 6px;font-size:11.5px;background:var(--surface-muted);color:var(--text-secondary)}
.debug-panel button.link,.debug-panel button.issueRow {color:var(--accent);font-size:12px}
.reuse {margin-top:10px}
.execute svg,.links svg{width:13px;height:13px}
.debug-panel .actions button.execute { flex:1;min-height:34px;color:white;background:var(--accent);font-weight:550 }
.debug-panel .actions button.execute:hover {filter:brightness(.92)}
.result {margin-top:17px;border-top:1px solid var(--line);padding-top:14px}
.result .ok {color:#13825c}.result .bad,.debug-panel .bad {color:#b44127}.historical {color:var(--muted)}
small {font-size:11.5px;font-weight:400}
.outdated {padding:7px 9px;color:#98531c;background:#fffaec;font-size:12px;border-radius:6px;margin-bottom:10px}
.cases{margin:12px 0 4px}
.cases.routes {flex-wrap:wrap}
.debug-panel .routes button {flex:1 1 auto;min-height:32px;height:auto;padding:5px 7px;overflow-wrap:anywhere}
.routes .outcome {display:block;margin-top:2px;font-size:11.5px;color:inherit}
.expected span {max-width:128px;overflow-wrap:anywhere}
.debug-panel .page-segments {margin:1px 0 10px}
.cases button {flex:1;font-size:12px;border:1px solid var(--line);padding:4px 5px}
.cases button[aria-pressed=true]{border-color:var(--accent);color:var(--accent);background:var(--soft)}
.conclusion{scroll-margin-block:12px;background:#f1f9f6;padding:9px 11px;border-radius:7px;margin-top:10px;font-size:12.5px}
.conclusion b {margin-left:10px;font-weight:600}
.conclusion.problem {background:#fff5f0;color:#973417}
.conclusion .issueRow{margin-top:5px}
h3 {font-size:13px;margin:17px 0 10px;font-weight:600}
.step {align-items:flex-start;gap:10px;position:relative}
.step:not(.last)::before{position:absolute;content:'';width:1px;top:22px;bottom:0;left:10px;background:var(--line-strong)}
.dot {flex:none;width:21px;height:21px;display:grid;place-items:center;border-radius:50%;font-size:11px;color:#167555;background:#e7f6ef}
.failed {color:#b44127;background:#fff0eb}
.body{flex:1;padding-bottom:12px;min-width:0}
.body .line{gap:6px}
.step-title {font-size:13px}
.step .link {padding:3px}
.step-title svg{width:12px;color:var(--muted)}
.reverse {transform:rotate(180deg)}
.body p {margin:3px 0 0;font-size:12px}
.body p.in {color:var(--text-secondary);background:var(--surface-subtle);border-radius:4px;padding:4px 7px}
.debug-panel .history-row{width:100%;justify-content:flex-start;border-bottom:1px solid var(--line);border-radius:0;gap:9px;padding:12px 4px}
.history-row small{display:block}
footer {border-top:1px solid var(--line);font-size:11px;padding:7px 14px}
@media(max-width:420px){.scroll{padding:8px 12px 14px}.debug-bar{padding:10px 12px 4px}}
</style>
