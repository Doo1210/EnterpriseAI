<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import {
  ArrowRight, ArrowUpRight, Bot, CircleAlert, CirclePlay, FileCheck2, GitFork,
  ListOrdered, MessageSquareText, PanelRight, Play, Plus, Settings2, UserRoundCheck, Workflow, Wrench, X,
} from 'lucide-vue-next'
import OperationalDetail from '@/components/asset-details/OperationalDetail.vue'
import { compare, inputIssue, objectIssue, operators, transform } from './objects.mjs'
import { issue } from './scenario.mjs'

const props = defineProps({
  item: { type: Object, required: true },
  pool: { type: Array, required: true },
  graph: { type: Object, required: true },
  process: Boolean,
  focusSection: String,
  libraryTools: Array,
})
const emit = defineEmits(['open','create','ask','debug'])
const overview = ref(false)
const selected = ref('condition')
const inspector = ref()
const canvas = ref()
const nodeNames = { start:'开始', tool:'调用工具', condition:'条件分支', result:'分支结果' }
const symbols = { gt:'>', gte:'≥', lt:'<', lte:'≤', eq:'=' }
const inverses = { gt:'≤', gte:'<', lt:'≥', lte:'>', eq:'≠' }
const tools = computed(() => props.pool.filter(o => o.kind === 'tool'))
const libraryName=computed(()=>props.item.libraryToolId ? props.libraryTools?.find(o=>o.kind==='tool' && o.id===props.item.libraryToolId)?.name || '待检查工具' : '')
const tool = computed(() => props.process ? props.graph.tool : tools.value.find(o => o.id === props.item.toolId))
const callers = computed(() => props.pool.filter(o => o.kind === 'assistant' && o.flowIds.includes(props.item.id)))
const input = computed(() => props.process ? 'targetMm、actualMm' : props.item.inputKey || '未指定')
const source = computed(() => tool.value ? tool.value.key : props.item.inputKey)
const mapping = computed(() => props.process ? 'deviationMm' : tool.value ? props.item.mapping ?? 'auto' : 'auto')
const automatic = computed(() => mapping.value === 'auto')
const field = computed(() => automatic.value ? source.value : mapping.value)
const mismatch = computed(() => !automatic.value && field.value !== source.value)
const op = computed(() => props.process ? 'gt' : props.item.operator || 'gt')
const threshold = computed(() => {
  if (!Number.isFinite(props.item.limit)) return '未设置'
  return props.process ? props.item.limit.toFixed(2) + ' mm' : String(props.item.limit)
})
const rule = computed(() => (field.value || '未设置') + ' ' + symbols[op.value] + ' ' + threshold.value)
const yes = computed(() => props.process ? '人工复核' : props.item.yes || '未设置')
const no = computed(() => props.process ? '提交审批' : props.item.no || '未设置')
const limitError = computed(() => props.process ? issue(props.item) : !Number.isFinite(props.item.limit) ? '请填写判断阈值' : '')
const mappingError = computed(() => mismatch.value
  ? '当前' + (tool.value ? '工具输出' : '开始节点输入') + '为 ' + (source.value || '空') + '，条件需要 ' + (field.value || '指定字段') + '。' : '')
const sections = computed(() => {
  const rows = [['开始', '接收 ' + input.value]]
  if (props.process) rows.push(['检查必填项', props.graph.skill.name, '缺少实测值时退回补录'])
  if (tool.value) rows.push(['调用工具', tool.value.name, '返回 ' + (source.value || '未指定字段')])
  else if(libraryName.value) rows.push(['资源库工具',libraryName.value,'试跑使用模拟输出'])
  rows.push(['条件分支', rule.value, mappingError.value || '满足时进入左侧分支，否则进入右侧分支'])
  return [
    { title:'运行条件', description:props.process ? '工艺卡送审。目标值与实测值使用毫米。' : '以「' + input.value + '」作为工作流输入，条件判断需要数值。' },
    { title:'流程步骤', columns:['节点','内容','说明'], rows },
    { title:'流程输出', entries:[{ title:'满足条件', text:yes.value }, { title:'不满足条件', text:no.value }] },
  ]
})

// 工艺卡保留两位小数，避免输入 0. 时光标跳到末尾。
const rawLimit = ref('')
function syncLimit() {
  const limit = props.item.limit
  rawLimit.value = !Number.isFinite(limit) ? '' : props.process && !limitError.value ? limit.toFixed(2) : String(limit)
}
watch(() => [props.item.id,props.item.limit], ([id, value], prev) => {
  if (id !== prev?.[0] || !rawLimit.value || value !== Number(rawLimit.value)) syncLimit()
}, { immediate:true })
function updateLimit(event) {
  rawLimit.value = event.target.value
  const value = event.target.valueAsNumber
  props.item.limit = Number.isFinite(value) ? value : null
}
async function selectNode(node) {
  selected.value = node
  await nextTick()
  const pane = inspector.value
  if (!pane) return
  pane.scrollTop = 0
  if (pane.offsetTop > 0) pane.parentElement.scrollTop = pane.offsetTop
}
watch(() => props.focusSection, key => {
  if (Object.hasOwn(nodeNames,key)) {
    overview.value = false
    selectNode(key)
  }
}, { immediate: true })
function revealCondition() {
  selectNode('condition')
  if (props.process) canvas.value.querySelector('input')?.focus()
}
function setTool(id) {
  props.item.toolId = id
  props.item.libraryToolId=''
  if (!id) props.item.mapping = 'auto'
}
function setMapping(mode) {
  props.item.mapping = mode === 'auto' ? 'auto' : source.value === 'auto' ? '' : source.value || ''
}

const sample = ref('')
const trial = ref('')
const failure = ref('')
watch([() => props.item, tool, sample], () => { trial.value = failure.value = '' }, { deep:true })
function tryBranch() {
  const value = sample.value.trim()
  if (!value) return failure.value = '请输入测试值'
  failure.value = mappingError.value || objectIssue(props.item)
  if (failure.value) return
  if (tool.value && objectIssue(tool.value)) return failure.value = '请先检查「' + tool.value.name + '」的配置'
  if (tool.value) {
    failure.value = inputIssue(tool.value,value)
    if (failure.value) return
  }
  const result = tool.value ? transform(tool.value, tool.value.inputType === 'number' ? Number(value) : value) : value
  if (!Number.isFinite(Number(result))) return failure.value = '该输入未返回数值，请检查工具及输入'
  const matched = compare(Number(result), op.value, props.item.limit)
  trial.value = result + ' ' + (matched ? symbols : inverses)[op.value] + ' ' + threshold.value + ' → ' + (matched ? yes.value : no.value)
}
</script>

<template>
  <div class="object-editor workflow-editor">
    <nav class="toolbar" aria-label="工作流视图">
      <button :aria-pressed="!overview" @click="overview=false"><Workflow/>流程画布</button>
      <button :aria-pressed="overview" @click="overview=true"><ListOrdered/>流程概览</button>
      <span class="spacer"></span>
      <button v-if="!overview" :aria-pressed="!!selected" aria-label="切换节点配置" title="切换节点配置"
        @click="selected ? selected='' : selectNode('condition')"><PanelRight/></button>
    </nav>

    <section v-if="overview" class="overview" aria-label="流程概览">
      <h2>{{ item.name }}</h2>
      <OperationalDetail category="工作流" :sections="sections"/>
      <div v-if="callers.length" class="callers">
        <strong>引用助理</strong>
        <button v-for="caller in callers" :key="caller.id" @click="emit('open',caller.id)">
          <Bot/>{{ caller.name }}<ArrowUpRight/>
        </button>
      </div>
    </section>

    <div v-else class="workspace">
      <section ref="canvas" class="canvas" aria-label="工作流画布">
        <div class="diagram">
          <button class="node" :class="{ active:selected==='start' }" aria-label="配置开始节点" @click="selectNode('start')">
            <span class="glyph green"><CirclePlay/></span>
            <span class="node-content"><strong>开始</strong><small>{{ input }}</small></span>
            <Settings2/>
          </button>
          <div class="edge"></div>
          <button class="node" :class="{active:selected==='tool',optional:!tool && !libraryName}" aria-label="配置工具节点" @click="selectNode('tool')">
            <span class="glyph amber"><Wrench/></span>
            <span class="node-content">
              <strong>{{ tool?.name || libraryName || '添加工具' }}</strong>
              <small>{{ libraryName?'资源库 · 模拟输出':tool ? '输出 · ' + (tool.key || '未指定') : '可选，默认直接判断输入' }}</small>
            </span>
            <component :is="tool||libraryName?Settings2:Plus"/>
          </button>
          <div class="edge"></div>
          <div class="decision" :class="{active:selected==='condition',invalid:mismatch || limitError}">
            <button class="node" aria-label="配置条件节点" @click="selectNode('condition')">
              <span class="glyph"><GitFork/></span>
              <span class="node-content"><strong>{{process?'判断偏差':'条件分支'}}</strong><small>{{rule}}</small></span>
              <component :is="mismatch || limitError ? CircleAlert : Settings2"/>
            </button>
            <label v-if="process" class="inline-limit">
              复核阈值
              <input type="number" inputmode="decimal" min="0" max="1000" step="0.01" aria-label="复核阈值（mm）"
                :value="rawLimit" :aria-invalid="!!limitError" @input="updateLimit" @blur="syncLimit" @focus="selected='condition'"/>mm
            </label>
            <p v-if="limitError || mismatch" role="alert">{{limitError || mappingError}}</p>
          </div>
          <div class="branches">
            <div v-for="(outcome,index) in [yes,no]" :key="index" class="branch">
              <small>{{ (index ? inverses : symbols)[op] }} {{ threshold }}</small>
              <button class="node result" :aria-label="index?'配置不满足分支':'配置结果节点'"
                :class="{active:selected==='result'}" @click="selectNode('result')">
                <span class="glyph" :class="index?'green':'amber'"><component :is="index?FileCheck2:UserRoundCheck"/></span>
                <strong>{{ outcome }}</strong>
              </button>
            </div>
          </div>
        </div>
        <div v-if="callers.length || process" class="related">
          <button v-if="callers.length" @click="emit('open',callers[0].id)">
            <Bot/>调用方 · {{ callers[0].name }}<ArrowUpRight/>
          </button>
          <button v-if="process" @click="emit('open',graph.skill.id)">缺值处理 · {{ graph.skill.name }}<ArrowUpRight/></button>
        </div>
      </section>

      <aside v-if="selected" ref="inspector" class="inspector" aria-label="节点配置">
        <header><strong>{{nodeNames[selected]}}</strong><span class="spacer"></span>
          <button aria-label="关闭节点配置" @click="selected=''"><X/></button>
        </header>
        <div v-if="selected==='start'" class="fields">
          <template v-if="process">
            <h3>工艺卡输入</h3>
            <div class="data-row"><code>targetMm</code><small>目标值 · 必填</small></div>
            <div class="data-row"><code>actualMm</code><small>实测值</small></div>
            <p>实测值缺失时退回补录，停止后续步骤。</p>
            <button @click="emit('open',graph.skill.id)">查看{{ graph.skill.name }}<ArrowUpRight/></button>
          </template>
          <template v-else>
            <label>输入字段<input v-model.trim="item.inputKey" aria-label="输入字段" placeholder="value" spellcheck="false"/></label>
            <p>输入字段可使用英文、数字和下划线，不能以数字开头。</p>
            <div class="mapping"><code>{{input}}</code><ArrowRight/><span>{{tool ? '工具参数 ' + tool.inputKey : '条件分支'}}</span></div>
            <button @click="selectNode('tool')">配置下一步<ArrowRight/></button>
          </template>
        </div>
        <div v-if="selected==='tool'" class="fields">
          <template v-if="!process">
            <label>调用工具
              <select :value="libraryName?'@library':item.toolId" aria-label="选择工具" @change="setTool($event.target.value)">
                <option v-if="libraryName" value="@library" disabled>资源库 · {{libraryName}}</option>
                <option value="">跳过工具，直接判断输入</option>
                <option v-for="o in tools" :key="o.id" :value="o.id">{{o.name}}</option>
              </select>
            </label>
            <button aria-label="新建工具" @click="emit('create','tool','toolId')"><Plus/>新建工具</button>
          </template>
          <template v-if="tool">
            <h3>输入映射</h3>
            <div v-if="!process" class="mapping"><code>{{input}}</code><ArrowRight/><code>{{tool.inputKey || '未指定'}}</code></div>
            <div v-else class="mapping"><span>目标值与实测值</span><ArrowRight/><code>{{input}}</code></div>
            <h3>输出字段</h3><code class="token">{{tool.key || '未指定'}}</code>
            <p>{{tool.text}}</p>
            <button @click="emit('open',tool.id)">打开{{tool.name}}<ArrowUpRight/></button>
          </template>
          <button @click="selectNode('condition')">配置条件分支<ArrowRight/></button>
        </div>
        <div v-if="selected==='condition'" class="fields">
          <template v-if="process">
            <h3>判断字段</h3>
            <div class="mapping"><span>{{tool.name}}</span><ArrowRight/><code>deviationMm</code></div>
            <button v-if="mismatch" class="warning" @click="emit('open',tool.id)"><CircleAlert/>修复工具输出<ArrowUpRight/></button>
            <button v-else @click="emit('open',tool.id)">打开校核工具<ArrowUpRight/></button>
            <h3>判断规则</h3>
            <p>偏差超过阈值时转人工复核，等于或低于阈值时提交审批。</p>
            <button @click="revealCondition">调整阈值<ArrowRight/></button>
            <button @click="emit('ask','帮我把送审流程的复核阈值改为 0.20 mm，等于阈值时仍提交审批。')">
              <MessageSquareText/>请 Agent 修改
            </button>
          </template>
          <template v-else>
            <label>判断字段来源
              <select :value="automatic?'auto':'custom'" aria-label="判断字段来源" @change="setMapping($event.target.value)">
                <option value="auto">{{tool?'自动跟随工具输出':'自动跟随输入字段'}}</option>
                <option v-if="tool" value="custom">指定字段名</option>
              </select>
            </label>
            <div v-if="automatic" class="mapping"><span>{{tool ? tool.name : '开始'}}</span><ArrowRight/><code>{{field || '未设置'}}</code></div>
            <label v-else>指定字段名<input v-model.trim="item.mapping" aria-label="指定字段名" spellcheck="false"/></label>
            <p v-if="libraryName">使用测试输入模拟「{{libraryName}}」的输出。</p>
            <button v-else-if="!tool" @click="selectNode('tool')"><Plus/>选择工具作为数据来源</button>
            <button v-if="mismatch" class="warning" @click="item.mapping='auto'"><CircleAlert/>改为自动跟随</button>
            <label>比较方式
              <select v-model="item.operator" aria-label="比较方式">
                <option v-for="(name,key) in operators" :key="key" :value="key">{{name}}（{{symbols[key]}}）</option>
              </select>
            </label>
            <label>判断阈值
              <input type="number" step="any" aria-label="判断阈值" :value="rawLimit" @input="updateLimit" @blur="syncLimit"/>
            </label>
            <button @click="emit('ask','请检查「'+item.name+'」的条件与字段映射。')"><MessageSquareText/>检查条件</button>
          </template>
          <button @click="selectNode('result')">查看分支结果<ArrowRight/></button>
        </div>
        <div v-if="selected==='result'" class="fields">
          <template v-if="!process">
            <label>满足条件时<input v-model="item.yes" aria-label="满足条件时" placeholder="填写结果"/></label>
            <label>不满足条件时<input v-model="item.no" aria-label="不满足条件时" placeholder="填写结果"/></label>
            <h3>{{tool?'包含工具的分支试算':'分支试算'}}</h3>
            <div class="sample">
              <input v-model="sample" aria-label="测试输入" :placeholder="input" @keydown.enter.prevent="tryBranch"/>
              <button @click="tryBranch">试算</button>
            </div>
            <p v-if="failure" role="alert">{{failure}}</p>
            <div v-if="trial" class="trial-result" role="status">{{trial}}</div>
          </template>
          <template v-else>
            <h3>满足条件时</h3><div class="mapping">人工复核</div>
            <h3>不满足条件时</h3><div class="mapping">提交审批</div>
            <h3>缺少实测值时</h3><div class="mapping">退回补录</div>
          </template>
          <button @click="emit('debug')"><Play/>单独调试分支</button>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.workflow-editor {
  --track:#a9bcda;
  display:flex; flex-direction:column; flex:1; min-width:0; min-height:0; container:flowpane / inline-size;
  color:var(--text); background:var(--surface); font-size:13px; line-height:1.55;
}
.workflow-editor * { min-width:0; }
.workflow-editor button {
  display:inline-flex; align-items:center; justify-content:center; gap:6px; padding:5px 8px; border:0;
  background:none; border-radius:6px; font:inherit; color:var(--text-secondary); text-align:left;
}
.workflow-editor button:hover { color:var(--accent); background:var(--soft); }
.workflow-editor button:focus-visible { outline:2px solid var(--accent); outline-offset:1px; }
.workflow-editor :deep(.lucide) { flex:none; width:15px; height:15px; stroke-width:1.8; }
.workflow-editor strong { font-weight:600; }
.workflow-editor small,.workflow-editor p { font-size:12px; color:var(--muted); margin:0; }
.workflow-editor [role=alert],.workflow-editor .warning { color:#ad451a; }
.workflow-editor code { font:12px/1.5 var(--studio-mono); overflow-wrap:anywhere; }
.toolbar,.inspector header,.mapping,.sample,.data-row,.inline-limit { display:flex; align-items:center; gap:7px; }
.spacer { flex:1; }
.toolbar { flex:none; border-bottom:1px solid var(--line); padding:6px 10px; gap:4px; }
.toolbar button { font-size:12px; }
.toolbar button[aria-pressed=true] { color:var(--accent); background:var(--soft); font-weight:550; }
.workspace { position:relative; flex:1; display:flex; min-height:0; overflow:hidden; }
.canvas {
  flex:1; display:flex; flex-direction:column; overflow:auto; background:radial-gradient(circle,#d5dfef .9px,transparent 1px) #f8fafd;
  background-size:17px 17px; padding:20px 14px 14px; gap:14px; container:diagram / inline-size;
}
.diagram { width:min(100%,490px); margin:auto; display:flex; flex-direction:column; align-items:center; }
button.node,.decision {
  display:flex; align-items:center; width:min(100%,278px); background:var(--surface);
  border:1px solid #ccd8ed; border-radius:10px; box-shadow:0 2px 4px #24396105; overflow-wrap:anywhere;
}
button.node {
  text-align:left; padding:13px 14px; gap:11px; color:var(--text); justify-content:flex-start;
}
button.node:hover,.decision:hover { border-color:var(--accent); background:var(--surface); }
.node.active,.decision.active { border-color:var(--accent); box-shadow:0 0 0 3px var(--soft); }
.node.optional { border-style:dashed; }
.glyph {
  display:grid; place-items:center; flex:none; width:28px; height:28px;
  color:var(--accent); background:var(--soft); border-radius:8px;
}
.green { background:#e6f6f1; color:#087768; }
.amber { background:#fff3df; color:#ac6308; }
.node-content { display:grid; gap:2px; flex:1; }
.node > svg { color:var(--hint); }
.node:hover > svg,.active > svg { color:var(--accent); }
.edge { height:31px; border-left:1.5px solid var(--track); position:relative; }
.edge:before,.edge:after,.branch:after {
  content:''; background:white; position:absolute; left:50%; width:6px; height:6px;
  border-radius:50%; border:1px solid var(--track); transform:translate(-60%,-50%);
}
.edge:after,.branch:after {
  top:auto; bottom:3px; height:6px; width:6px; border:solid var(--track); border-width:0 1.5px 1.5px 0;
  border-radius:0; transform:translate(-55%,0) rotate(45deg); background:none;
}
.decision { flex-direction:column; }
.decision .node { box-shadow:none; border:none; width:100%; }
.decision.invalid { border-color:#d58959; }
.decision p { margin:0 12px 10px; align-self:flex-start; }
.inline-limit { padding:0 14px 12px; width:100%; font-size:12px; color:var(--text-secondary); }
.inline-limit input { width:94px; margin-left:auto; font-family:var(--studio-mono); }
.branches { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); position:relative; width:100%; padding-top:21px; gap:16px; }
.branches:before { content:''; position:absolute; left:50%; top:0; height:21px; border-left:1.5px solid var(--track); }
.branches:after {
  content:''; position:absolute; top:21px; left:calc(25% - 4px); right:calc(25% - 4px);
  border:solid var(--track); border-width:1px 1px 0; border-radius:10px 10px 0 0; height:44px;
}
.branch { display:flex; flex-direction:column; align-items:center; position:relative; }
.branch small { margin:10px 0 15px; padding:0 5px; font-variant-numeric:tabular-nums; background:#f8fafd; z-index:1; }
.branch:after { top:34px; }
.branch button.result { justify-content:center; padding-inline:10px; height:100%; z-index:1; }
.related,.callers { display:flex; flex-wrap:wrap; gap:9px; align-items:center; }
.related { justify-content:center; }
.related button,.callers button { background:var(--surface); border:1px solid var(--line); font-size:12px; overflow-wrap:anywhere; }
.inspector { width:clamp(242px,36%,300px); border-left:1px solid var(--line); overflow:auto; overflow-wrap:anywhere; }
.inspector header { background:var(--surface); padding:11px 12px 11px 16px; border-bottom:1px solid var(--line); }
.fields { padding:17px 16px 20px; display:grid; gap:14px; }
.fields label { display:grid; font-size:12px; color:var(--text-secondary); gap:6px; }
.fields h3 { font-size:12.5px; margin:2px 0 -6px; font-weight:550; }
.fields h3:not(:first-child) { border-top:1px solid var(--line); padding-top:16px; }
.fields input,.fields select,.inline-limit input {
  border:1px solid #cfd7e5; border-radius:6px; background:var(--surface);
  color:var(--text); padding:7px 9px; font-size:13px;
}
.fields input,.fields select { width:100%; }
.fields :is(input,select):focus,.inline-limit input:focus {
  outline:none; border-color:var(--accent); box-shadow:0 0 0 2px var(--soft);
}
.fields button { font-size:12px; color:var(--accent); justify-self:start; padding:3px 4px; }
.fields p { line-height:1.7; }
.mapping,.token,.trial-result { border-radius:7px; padding:9px; background:var(--surface-muted); font-size:12px; }
.mapping svg { color:var(--hint); }
.trial-result { color:#126848; background:#ebf8f0; }
.data-row { justify-content:space-between; }
.sample button { flex:none; background:var(--soft); padding:8px 10px; }
.overview { flex:1; overflow:auto; padding:22px clamp(13px,5cqw,40px); overflow-wrap:anywhere; }
.overview h2 { font-size:17px; margin:0 0 18px; }
.callers { margin-top:16px; border-top:1px solid var(--line); padding-top:14px; }
@container diagram (max-width:350px) {
  .branch button.result { padding:10px 5px; gap:6px; }
  .branch .glyph { width:21px; height:21px; }
  .result strong { font-size:12px; }
  button.node { padding:11px; }
}
@container flowpane (max-width:625px) {
  .workspace { display:block; overflow:auto; scroll-padding-block:12px; }
  .canvas { overflow:visible; min-height:min(100%,485px); padding:20px 12px; }
  .inspector { width:100%; border-top:1px solid var(--line); border-left:none; overflow:visible; }
  .fields { padding:14px; gap:12px; }
  .fields label { gap:4px; }
  .toolbar { padding-inline:5px; gap:1px; }
  .toolbar button { padding:5px; gap:4px; }
}
@container flowpane (max-width:304px) {
  .toolbar button svg { display:none; }
  .toolbar button[aria-label="切换节点配置"] { display:none; }
}
</style>
