<script setup>
import { computed, ref } from 'vue'
import { ChevronRight, Info, Play, Library, Blocks } from 'lucide-vue-next'
import { objectIssue, references } from './objects.mjs'
import { objectKinds } from './projectHome'
import ProjectPreview from './ProjectPreview.vue'
import PlanChoice from './PlanChoice.vue'
import { changePlan, planObjects } from './planChanges.mjs'

const props = defineProps({ row: Object, pool: Array, plan: Object, showTest: Boolean, resources:Array, sample:String, catalog:Array })
const emit = defineEmits(['open', 'test', 'locate','changed'])
const choice=ref()
const error=ref('')
const assistant=computed(()=>props.pool.find(o=>o.id===props.plan.assistantId))
const activeObjects=computed(()=>planObjects(props.pool,props.resources,assistant.value))
function adjust(item,local=false){
  error.value=''
  choice.value={item,local}
}
function apply(action){
  try {
    const from=choice.value.item
    const to=changePlan(props,action)
    choice.value=null
    emit('changed',to,from)
  } catch(e) {error.value=e.message}
}
const reused = computed(()=>props.resources.filter(item=>item.available))
const unavailable = computed(()=>props.resources.filter(item=>!item.available))
// 外部节点只在关系图中投影。跳转至助理的引用或开关，不能从项目直接修改资源库原件。
const diagram = computed(()=>{
  const nodes = reused.value.map(o=>({ ...o, id:o.key, dirty:false }))
  const links = nodes.map(o=>[props.plan.assistantId, o.id])
  const ids=new Set(activeObjects.value.map(o=>o.id))
  for(const item of activeObjects.value){
    const tool=reused.value.find(r=>r.kind==='tool' && r.id===item.libraryToolId)
    if(tool) links.push([item.id,tool.key])
  }
  return { ...props.row, count:ids.size+nodes.length, objects:[...props.row.objects.filter(o=>ids.has(o.id)),...nodes],
    links:[...props.row.links.filter(([a,b])=>ids.has(a)&&ids.has(b)),...links] }
})
function edit(id) {
  const item = props.resources.find(o=>o.key===id)
  if(item) emit('locate', {id:props.plan.assistantId, section:item.section})
  else emit('open',id)
}

const symbols = { gt:'>', gte:'≥', lt:'<', lte:'≤', eq:'=' }
const operations = { length:'统计字符数', double:'数值翻倍', echo:'原样返回' }

function describe(item) {
  const refs = references(item, props.pool)
  const tool = refs.find(o => o.kind === 'tool') || props.resources.find(r=>r.kind==='tool' && r.id===item.libraryToolId)
  switch (item.kind) {
    case 'assistant': {
      const counts = ['skill', 'tool', 'flow'].map(kind => {
        const n = refs.filter(o => o.kind === kind).length
        return n && n + ' 个' + objectKinds[kind].label
      })
      if (item.id===props.plan.assistantId && reused.value.length) counts.push('复用 ' + reused.value.length + ' 项资源')
      return counts.filter(Boolean).join('、') || '未关联技能、工具或工作流'
    }
    case 'skill':
      return [item.trigger && '触发词「' + item.trigger + '」', tool && '调用' + tool.name]
        .filter(Boolean).join(' · ') || item.text.split('\n')[0]
    case 'tool':
      return [item.inputKey, operations[item.operation], item.key].join(' → ')
    case 'flow': {
      const field = tool?.library ? tool.name+'（模拟输出）' : tool ? (item.mapping === 'auto' ? tool.key : item.mapping) : item.inputKey
      const rule = [field, symbols[item.operator], item.limit].join(' ')
      return rule + ' 时' + item.yes + '，否则' + item.no
    }
    case 'plugin':
      return [item.type, item.mount, refs[0]?.name].filter(Boolean).join(' · ')
  }
}

// 结构与参数始终读取当前草稿，只有生成时采用的假设保留原文。
const entries = computed(() => activeObjects.value.map(item => {
  const issue = objectIssue(item)
  return { item, issue, summary: issue || describe(item), ...objectKinds[item.kind] }
}))
const notes = computed(() => props.plan.notes.map(text => {
  const named = activeObjects.value.find(o => o.name && text.includes(o.name))
  const kind = /阈值|分支|工作流|条件|判断/.test(text) ? 'flow'
    : /挂载|插件|工作台|扩展/.test(text) ? 'plugin'
    : /工具|接口|字段/.test(text) ? 'tool'
    : /技能|触发词/.test(text) ? 'skill' : 'assistant'
  const options = activeObjects.value.filter(o => o.kind === kind)
  const matching = options.find(o => o.kind === 'flow' && o.name.startsWith(text.slice(0, 4)))
    || options.find(o => o.kind === 'flow' && text.includes(' ' + o.limit))
  return { text, target: named || (options.length === 1 ? options[0] : matching) }
}))
</script>

<template>
  <section class="project-plan" aria-label="项目方案">
    <div class="plan-scroll">
      <header class="plan-heading">
        <h2>{{ row.name }}</h2>
        <span>{{ entries.length }} 个开发对象 · <template v-if="reused.length">复用 {{reused.length}} 项 · </template>{{ diagram.links.length }} 处关联</span>
      </header>
      <div v-if="diagram.links.length && diagram.count <= 9" class="plan-graph">
        <ProjectPreview :item="diagram" compact-graph @edit="edit" />
      </div>
      <div class="plan-entries" role="group" aria-label="资源库复用">
        <h3 class="section-heading reused"><Library :size="15"/>资源库复用 <b>{{reused.length}}</b>
          <span v-if="resources.length">点名称查看助理配置</span>
        </h3>
        <p v-if="!resources.length" class="empty-reuse">
          {{plan.adjusted ? '当前方案未复用资源，可在下方选择「改为复用」。' : plan.reused?.length ? '当前助理已移除原有引用。' : '已检查可用的技能、工具和工作流，没有直接匹配项。'}}
        </p>
        <div v-for="item of [...reused,...unavailable]" :key="item.key" class="plan-line">
        <button type="button" class="entry-button"
          :aria-label="'管理'+item.name+'引用'" :title="item.reason || item.description" @click="edit(item.key)">
          <span class="plan-icon" :style="{'--tone':objectKinds[item.kind].color}"><component :is="objectKinds[item.kind].icon" :size="16"/></span>
          <span class="plan-entry">
            <span class="entry-name"><strong>{{item.name}}</strong><small>{{objectKinds[item.kind].label}}</small></span>
            <span class="entry-summary" :class="{issue:!item.available}">{{item.reason || [item.source || item.group, item.description].filter(Boolean).join(' · ')}}</span>
          </span>
          <span class="source-tag" :class="{issue:!item.available}" :title="item.match">{{item.available ? (item.kind==='tool'?'已开启':'已引用') : '待处理'}}</span>
          <ChevronRight :size="15" />
        </button>
        <div class="entry-actions">
          <button :aria-label="'更换'+item.name" @click="adjust(item)">更换</button>
          <button :aria-label="item.name+'改为自研'" @click="adjust(item,true)">改为自研</button>
        </div>
        </div>
      </div>
      <div class="plan-entries" role="group" aria-label="开发对象配置">
        <h3 class="section-heading"><Blocks :size="15"/>本项目待开发 <b>{{entries.length}}</b><span>已生成可编辑草稿</span></h3>
        <div v-for="{item, label, icon, color, issue, summary} in entries" :key="item.id" class="plan-line">
        <button class="entry-button"
          type="button" :aria-label="'编辑' + item.name + '配置'" :title="summary" @click="$emit('open', item.id)">
          <span class="plan-icon" :style="{ '--tone': color }"><component :is="icon" :size="16" /></span>
          <span class="plan-entry">
            <span class="entry-name"><strong>{{ item.name }}</strong><small>{{ label }}</small></span>
            <span class="entry-summary" :class="{ issue }">{{ summary }}</span>
          </span>
          <ChevronRight :size="15" />
        </button>
        <div class="entry-actions" v-if="['skill','flow','tool'].includes(item.kind)">
          <button :aria-label="item.name+'改为复用'" @click="adjust(item)">改为复用</button>
        </div>
        </div>
      </div>
      <aside v-if="notes.length" class="plan-notes">
        <strong><Info :size="14" />生成时的假设</strong>
        <div v-for="{text,target} in notes" :key="text">
          <span>{{ text }}</span>
          <button v-if="target" type="button" :aria-label="'调整' + target.name" @click="$emit('open',target.id)">
            调整{{ objectKinds[target.kind].label }}
          </button>
        </div>
      </aside>
    </div>
    <footer v-if="showTest && plan.assistantId && sample" class="plan-test">
      <div><strong>联调示例</strong><small>本地模拟</small><p :title="sample">{{ sample }}</p></div>
      <button type="button" class="theme-primary" @click="$emit('test')"><Play :size="13" />用示例联调</button>
    </footer>
    <PlanChoice v-if="choice" :from="choice.item" :local="choice.local" :catalog="catalog" :pool="pool" :resources="resources"
      :assistant="assistant" :error="error" @cancel="choice=null" @apply="apply"/>
  </section>
</template>

<style scoped>
.project-plan {
  container: plan / inline-size;
  display:flex; flex-direction:column; min-height:0; flex:1;
  color:var(--text); background:var(--surface); font-size:13px;
}
.plan-scroll { flex:1; overflow:auto; overscroll-behavior:contain; padding:0 20px 16px }
.plan-heading { display:flex; flex-wrap:wrap; align-items:center; gap:4px 16px; padding:17px 0 12px }
.plan-heading h2 { margin:0; font-size:17px; font-weight:600; overflow-wrap:anywhere }
.plan-heading span, small { color:var(--muted); font-size:12px; font-weight:400 }
.plan-graph {
  padding-inline:12px; border-radius:10px;
  background:radial-gradient(#bdcbe664 .8px, transparent 1px) 0 0/15px 15px, var(--surface-muted);
}
/* 关系图空间不足时，直接使用下面带配置摘要的列表。 */
.plan-graph :deep(.compact-objects) { display:none }
.plan-graph :deep(.network) { position:relative; height:204px }
.plan-graph :deep(.network.dense) { height:222px }
.plan-entries { margin:4px -8px 0 }
.section-heading { display:flex; align-items:center; gap:6px; font-size:13px; font-weight:600; margin:0 8px; padding:13px 0 4px; color:var(--accent) }
.section-heading b {font-weight:550}
.section-heading.reused {color:#12785f}
.section-heading span {font-weight:400; color:var(--muted); font-size:12px; margin-left:auto}
.plan-entries+.plan-entries {border-top:1px solid var(--line); margin-top:9px}
.empty-reuse {font-size:12px;color:var(--muted);margin:5px 8px 12px;line-height:1.55}
.source-tag {font-size:11px; flex:none; color:#16755e; background:#e8f8f3; border-radius:5px; padding:3px 6px}
.source-tag.issue {color:#aa6610; background:#fff6df}
.plan-line {display:flex;align-items:center;gap:4px}
.entry-actions {display:flex;padding:0 6px 0 0;gap:3px;flex:none}
.entry-actions button {border:0;background:none;color:var(--accent);padding:6px 8px;font-size:12px;border-radius:6px;cursor:pointer}
.entry-actions button:hover {background:var(--soft)}
@container plan (max-width:480px) {
  .plan-line {flex-wrap:wrap;gap:0}
  .plan-entries .plan-line .entry-button {flex-basis:100%}
  .entry-actions {margin:-5px 0 4px 40px}
}
.plan-entries .entry-button {
  flex:1;min-width:0;
  display:flex; align-items:center; gap:10px; padding:9px 8px; text-align:left; width:100%;
  border:0; border-radius:8px; background:transparent; color:inherit; font:inherit;
}
.entry-button:is(:hover,:focus-visible) { background:var(--surface-hover) }
.plan-entries button>svg { color:var(--hint); flex:none }
.plan-entries button:is(:hover,:focus-visible) :is(strong,svg:last-child) { color:var(--accent) }
.plan-icon {
  display:grid; place-items:center; width:30px; height:30px; flex:none; border-radius:8px;
  color:var(--tone); background:color-mix(in srgb,var(--tone) 9%,transparent);
}
.plan-entry { min-width:0; flex:1; line-height:1.5 }
.entry-name { display:flex; gap:8px; align-items:center }
.entry-name strong { overflow-wrap:anywhere; font-weight:550 }
.entry-name small { flex:none; font-size:11px }
.entry-summary, .plan-test p {
  display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden; overflow-wrap:anywhere;
}
.entry-summary { font-size:12px; color:var(--text-secondary) }
.entry-summary.issue { color:#aa6610 }
.plan-notes { border-top:1px solid var(--line); margin-top:6px; padding-top:10px; color:var(--text-secondary); font-size:12px; line-height:1.7 }
.plan-notes strong { display:flex; align-items:center; gap:5px; margin-bottom:3px; font-weight:550 }
.plan-notes button { font:inherit; color:var(--accent); border:0; background:none; padding:0; margin-left:6px }
.plan-notes button:hover { text-decoration:underline }
.plan-test { display:flex; align-items:center; gap:14px; padding:13px 20px; border-top:1px solid var(--line) }
.plan-test div { flex:1; min-width:0 }
.plan-test strong { font-weight:550; margin-right:8px }
.plan-test p { margin:3px 0 0; color:var(--text-secondary); line-height:1.5 }
.plan-test button { display:inline-flex; align-items:center; justify-content:center; gap:6px; height:32px; padding:0 12px; font-size:13px; border-radius:7px }
@container plan (max-width:430px) {
  .plan-scroll, .plan-test { padding-inline:14px }
  .plan-test { flex-direction:column; align-items:stretch; gap:8px }
}
</style>
