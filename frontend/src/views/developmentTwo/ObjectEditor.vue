<script setup>
import { computed, ref, watch } from 'vue'
import {
  ArrowUpRight, Braces, ChevronRight, CircleCheck, FileText, MessageSquareText,
  Minus, Play, Plus, SquareFunction,
} from 'lucide-vue-next'
import ConversationMarkdown from '@/components/ConversationMarkdown.vue'
import FilterTabs from '@/components/FilterTabs.vue'
import { extensionMenuIcon, resourceIcons } from '@/resourceNavigation'
import { locations, inputIssue, matchTrigger, mounts, objectIssue, transform } from './objects.mjs'
import { issue, types } from './project.mjs'

const props = defineProps({
  item: { type: Object, required: true },
  pool: { type: Array, default: () => [] },
  // 工艺卡模板的配套对象和接口由预设的联调搭配提供。
  graph: Object,
  libraryTools: Array,
})
const emit = defineEmits(['open', 'create', 'ask', 'run'])
const icons = {
  assistant: resourceIcons.助理, skill: resourceIcons.技能, tool: resourceIcons.工具,
  flow: extensionMenuIcon('workflow'), plugin: resourceIcons.能力扩展,
}
const preset = computed(() => !!props.graph)
const participating = computed(() => props.graph?.[props.item.kind]?.id === props.item.id)
const companion = computed(() => {
  if (props.item.kind === 'skill') return 'tool'
  if (props.item.kind === 'plugin' && ['工作台','会话扩展'].includes(props.item.type)) return 'assistant'
  return ''
})
const field = computed(() => companion.value + 'Id')
const options = computed(() => props.pool.filter(o => o.kind === companion.value))
const libraryTool = computed(()=>props.libraryTools?.find(o=>o.kind==='tool' && o.id===props.item.libraryToolId))
const bound = computed(() => {
  if (preset.value) return props.graph[companion.value]
  return options.value.find(o => o.id === props.item[field.value])
})
const consumers = computed(() => {
  const { kind, id } = props.item
  if (preset.value) {
    if (kind === 'plugin') return []
    const { flow, skill } = props.graph
    const linked = props.pool.filter(o=>o[kind+'Ids']?.includes(id))
    return kind === 'tool' && participating.value ? [...linked, skill, flow] : linked
  }
  return props.pool.filter(o => o[kind + 'Id'] === id || o[kind + 'Ids']?.includes(id))
})
function open(item) {
  emit('open', item.id)
}

const modes = [{ value:'source', label:'编辑' }, { value:'preview', label:'预览' }]
const mode = ref('source')
const hasTrigger = computed(() => !!props.item.trigger?.replace(/[，,;；\s]/g, ''))
const typesOfInput = { any:'不限', number:'数字', string:'文本' }
const operations = { echo:'原样返回', length:'统计字符数', double:'数值翻倍' }
const outputType = computed(() => preset.value || props.item.operation !== 'echo' ? 'number' : props.item.inputType)
const location = computed(() => locations[props.item.type])
const placement = computed(() => preset.value ? location.value.preset[0] : props.item.mount)
const payload = computed(() => props.item.example?.trim() || (preset.value ? location.value.preset[1] : location.value.sample))
const problem = computed(() => {
  const item = props.item
  if (preset.value && location.value && item.key !== location.value.preset[2]) return '当前入口需要传入 ' + location.value.preset[2]
  return preset.value ? issue(item) : objectIssue(item)
})
const manifest = computed(() => {
  const item = props.item
  if (item.kind === 'plugin') {
    const preview = { type:item.type, name:item.name, description:item.description, mount:placement.value,
      action:item.text, input:{ [item.key]:payload.value } }
    if (bound.value && item.type === '工作台') preview.assistant = bound.value.name
    return preview
  }
  const inputs = preset.value ? { targetMm:'number', actualMm:'number' } : { [item.inputKey]:item.inputType }
  return { name:item.name, description:item.text, inputs, required:preset.value || item.required ? Object.keys(inputs) : [],
    operation:preset.value ? 'abs(actualMm - targetMm)' : item.operation, outputs:{ [item.key]:outputType.value } }
})

const result = ref('')
const error = ref('')
watch([() => props.item, bound], () => { result.value = error.value = '' }, { deep:true })
function tryEntry() {
  const item = props.item
  error.value = problem.value
  if (error.value) return
  if (preset.value && !participating.value) {
    emit('run', [placement.value, payload.value, location.value.preset[2]])
    return
  }
  result.value = '模拟入口可用 · ' + item.key + ' = ' + payload.value + (bound.value ? ' · ' + bound.value.name : '')
}
function trySample() {
  const item = props.item
  const value = item.example ?? ''
  error.value = problem.value
  if (error.value) return
  if (item.kind === 'skill') {
    if (!value.trim()) error.value = '请填写请求示例'
    else if (!matchTrigger(item, value)) error.value = '未命中触发词，试试其他请求或调整触发词。'
    else result.value = (hasTrigger.value ? '已命中触发词' : '可手动使用') + ' · 已加载 ' + item.text.length + ' 字技能指令'
    return
  }
  if (preset.value) {
    if (!value.trim() || !Number.isFinite(Number(value))) return error.value = '请输入有效实测值'
    result.value = item.key + ' = ' + (Math.round(Math.abs(Number(value) - 10) * 100) / 100).toFixed(2) + ' mm'
    return
  }
  error.value = inputIssue(item, value)
  if (error.value) return
  const output = transform(item, item.inputType === 'number' && value.trim() ? Number(value) : value)
  if (typeof output === 'number' && !Number.isFinite(output)) return error.value = '计算结果超出可用范围'
  result.value = item.key + ' = ' + (output === '' ? '空字符串' : output)
}
</script>

<template>
  <div class="object-editor">
    <section class="configuration" :aria-label="types[item.kind] + '配置'">
      <template v-if="item.kind === 'skill'">
        <label>技能描述
          <input v-model="item.description" aria-label="技能描述" placeholder="简述适用场景、任务和预期输出" />
        </label>
        <label>触发词
          <input v-model="item.trigger" aria-label="触发词" placeholder="多个词用逗号分隔，如「报修，工单」" />
          <small>{{ hasTrigger ? '请求包含任意一个触发词即可命中，仅模拟关键词匹配。' : '留空时通过手动指定技能来试用。' }}</small>
        </label>
        <div class="skill-source">
          <div class="row">
            <strong><FileText />SKILL.md</strong>
            <FilterTabs v-model="mode" label="技能指令显示方式" :options="modes" />
          </div>
          <textarea v-if="mode === 'source'" v-model="item.text" class="code" spellcheck="false" rows="9" aria-label="技能指令"
            placeholder="写下输入要求、执行步骤、异常处理和输出格式"></textarea>
          <div v-else class="rendered" role="region" aria-label="技能指令预览">
            <ConversationMarkdown v-if="item.text.trim()" :text="item.text" />
            <small v-else>切换至「编辑」填写指令后即可预览。</small>
          </div>
          <div class="row">
            <small>Markdown · {{ item.text.length.toLocaleString() }} 字符</small>
            <button @click="emit('ask', '请检查技能指令中的触发条件、执行步骤和异常处理。')">
              <MessageSquareText />检查指令
            </button>
          </div>
        </div>
      </template>

      <template v-else-if="item.kind === 'tool'">
        <label>工具说明
          <textarea v-model="item.text" aria-label="工具说明" rows="2" placeholder="描述工具的用途、输入要求和返回值"></textarea>
        </label>
        <section class="group">
          <div class="row">
            <strong>输入参数</strong>
            <label class="required" v-if="!preset"><input type="checkbox" v-model="item.required" aria-label="输入必填"/>必填</label>
            <small v-else>工艺卡送审 · 两项均必填</small>
          </div>
          <template v-if="preset">
            <div v-for="p in [['targetMm','目标值'],['actualMm','实测值']]" :key="p[0]" class="parameter">
              <code>{{ p[0] }}</code><small>number</small><span>{{ p[1] }} · mm</span>
            </div>
          </template>
          <div v-else class="columns">
            <label>输入字段<input v-model.trim="item.inputKey" aria-label="输入字段" class="code" spellcheck="false" placeholder="input" /></label>
            <label>输入类型
              <select v-model="item.inputType" aria-label="输入类型">
                <option v-for="(label, value) in typesOfInput" :key="value" :value="value">{{ label }} · {{ value }}</option>
              </select>
            </label>
          </div>
          <label v-if="!preset">处理方式
            <select v-model="item.operation" aria-label="处理方式">
              <option v-for="(label, value) in operations" :key="value" :value="value">{{ label }}</option>
            </select>
            <small v-if="item.operation === 'double'">输入必须能转换为数字。</small>
          </label>
          <code v-else class="formula">{{ item.key || '输出值' }} = | actualMm − targetMm |</code>
          <div class="columns">
            <label>输出字段<input v-model.trim="item.key" :aria-label="preset ? '偏差输出字段' : '输出字段'" class="code" spellcheck="false" placeholder="result" /></label>
            <label>输出类型<output class="type">{{ typesOfInput[outputType] }} · {{ outputType }}</output></label>
          </div>
          <button v-if="preset && item.key !== 'deviationMm'" class="invalid" @click="open(graph.flow)">
            {{ graph.flow.name }} 需要 deviationMm，请检查输出字段 <ArrowUpRight />
          </button>
        </section>
      </template>

      <template v-else-if="item.kind === 'plugin'">
        <div class="row">
          <strong><component :is="resourceIcons[item.type] || icons.plugin" class="plugin" />{{ item.type }}</strong>
          <small>dsh 插件</small>
        </div>
        <label>插件描述
          <input v-model="item.description" aria-label="插件描述" placeholder="说明入口用途和使用场景" />
        </label>
        <label>挂载位置
          <output v-if="preset" class="type">{{ placement }}</output>
          <select v-else v-model="item.mount" aria-label="挂载位置">
            <option v-for="position in mounts[item.type]" :key="position" :value="position">{{ position }}</option>
          </select>
          <small>{{ location.description }}</small>
        </label>
        <div class="columns">
          <label>入口名称<input v-model="item.text" aria-label="入口名称" placeholder="填写按钮文字" /></label>
          <label>传入字段<input v-model.trim="item.key" :aria-label="preset ? '输入字段' : '传入字段'" class="code" spellcheck="false" placeholder="objectId" /></label>
        </div>
      </template>

      <section v-if="companion" class="group">
        <div class="row">
          <strong><component :is="icons[companion]" :class="companion" />
            {{ item.kind === 'skill' ? '配套工具' : item.type === '工作台' ? '绑定助理' : '预览用助理' }}
          </strong>
          <button v-if="!preset" :aria-label="'新建' + types[companion]" @click="emit('create',companion,field)"><Plus />新建{{ types[companion] }}</button>
        </div>
        <div class="row choose">
          <select v-if="!preset" :value="item.libraryToolId?'@library':item[field]" :aria-label="'选择' + types[companion]"
            @change="item[field]=$event.target.value; if(item.kind==='skill')item.libraryToolId=''">
            <option v-if="item.libraryToolId" value="@library" disabled>资源库 · {{ libraryTool?.name || '待检查工具' }}</option>
            <option value="">{{ options.length ? '选择项目中的' + types[companion] : '项目中暂无' + types[companion] }}</option>
            <option v-for="option in options" :key="option.id" :value="option.id">{{ option.name }}</option>
          </select>
          <span v-else>沿用项目联调配置</span>
          <button v-if="bound" :aria-label="'打开' + bound.name" @click="open(bound)">{{ preset ? bound.name : '打开' }}<ArrowUpRight /></button>
          <button v-if="!preset && (item[field]||item.libraryToolId)" class="remove" :aria-label="'移除' + types[companion]" @click="item[field]=''; if(item.kind==='skill')item.libraryToolId=''"><Minus />移除</button>
        </div>
        <small v-if="item.kind === 'skill' && bound">使用这项技能的助理还需开启「{{ bound.name }}」。</small>
      </section>

      <section class="trial">
        <template v-if="item.kind === 'plugin'">
          <div class="row"><strong>入口预览</strong><small>{{ placement }}</small></div>
          <div class="row">
            <input v-model="item.example" aria-label="传入示例" :placeholder="payload" />
            <button class="run" :aria-label="preset ? undefined : '试用入口'" @click="tryEntry">
              <Play />{{ item.text || '试用入口' }}
            </button>
          </div>
          <small>模拟传入 {{ item.key || '待配置字段' }}，仅预览入口和参数。</small>
        </template>
        <template v-else>
          <div class="row">
            <strong v-if="item.kind==='skill'"><MessageSquareText />请求示例</strong>
            <strong v-else><SquareFunction />本地试算</strong>
            <small v-if="item.kind==='tool'">{{ preset ? '目标值 10 mm' : item.inputKey }}</small>
          </div>
          <div class="row">
            <input v-model="item.example" :aria-label="item.kind==='skill' ? '请求示例' : '测试输入'"
              :placeholder="item.kind==='skill' ? '输入一句试用请求' : preset ? '实测值（mm）' : '输入测试值'" @keydown.enter.prevent="trySample" />
            <button class="run" @click="trySample"><Play />{{ item.kind==='skill' ? '检查触发' : '试算' }}</button>
          </div>
        </template>
        <output v-if="result" class="trial-result" role="status"><CircleCheck />{{ result }}</output>
        <small v-if="error" class="invalid" role="alert">{{ error }}</small>
      </section>

      <details v-if="item.kind !== 'skill'" class="contract">
        <summary><Braces />{{ item.kind === 'plugin' ? '查看配置清单' : '查看输入输出定义' }} <ChevronRight /></summary>
        <pre>{{ JSON.stringify(manifest, null, 2) }}</pre>
      </details>
      <div v-if="consumers.length" class="consumers">
        <strong>被以下对象引用</strong>
        <button v-for="object in consumers" :key="object.id" @click="open(object)">
          <component :is="icons[object.kind]" :class="object.kind" />{{ object.name }}<ChevronRight />
        </button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.object-editor {
  flex: 1 1 auto; min-width: 0; min-height: 0; overflow: auto; container: editor / inline-size;
  font-size: 13px; color: var(--text); line-height: 1.55; background: var(--surface);
  overflow-wrap: anywhere;
}
.object-editor * { min-width: 0; }
.configuration { display: grid; grid-template-columns: minmax(0, 1fr); padding: 20px 26px 34px; max-width: 760px; margin-inline: auto; gap: 16px; }
.row, strong, button, summary { display: flex; align-items: center; gap: 7px; }
.row { justify-content: space-between; }
strong { font-size: 13px; font-weight: 600; }
small { color: var(--muted); font-size: 12px; font-weight: 400; }
svg { flex: none; width: 16px; height: 16px; stroke-width: 1.8; }
.assistant, .flow { color: var(--accent); }
.skill { color: #128172; }
.tool { color: #b87519; }
.plugin { color: #8454b4; }
label, .group, .trial, .consumers { display: grid; gap: 7px; }
label { font-weight: 550; }
button { background: none; color: var(--accent); border: none; font: inherit; font-size: 12px; padding: 3px 0; gap: 4px; }
button:hover { text-decoration: underline; }
button svg { width: 14px; height: 14px; }
input, textarea, select, .type {
  width: 100%; color: var(--text); border-radius: 7px; border: 1px solid var(--line-strong); background: var(--surface);
  font: inherit; font-size: 13px; font-weight: 400; padding: 7px 10px; line-height: 1.55;
}
input:focus, textarea:focus, select:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 2px var(--soft); }
select { height: 36px; cursor: pointer; text-overflow: ellipsis; }
textarea { resize: vertical; min-height: 68px; font-size: 14px; line-height: 1.8; padding: 10px 12px; }
.code, .trial-result, .contract pre { font: 13px/1.7 var(--studio-mono, monospace); }
.columns { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 14px; }
.group, .trial, .skill-source { border-radius: 9px; border: 1px solid var(--line); background: var(--surface); }
.group { gap: 12px; padding: 13px 15px; }
.required { display: flex; gap: 6px; align-items: center; font-size: 12px; font-weight: 400; cursor: pointer; }
.required input { margin: 0; width: 14px; height: 14px; accent-color: var(--accent); }
.choose { gap: 12px; }
.choose button { flex: none; }
.choose .remove { color: var(--muted); }
.parameter { display: grid; grid-template-columns: 1.2fr 1fr 1fr; gap: 8px; }
.type, .formula { display: block; background: var(--surface-subtle); color: var(--text-secondary); }
.type { border-color: var(--line); }
.formula { padding: 8px; border-radius: 7px; }
.skill-source { overflow: hidden; }
.skill-source .row { padding: 7px 12px; background: var(--surface-subtle); }
.skill-source .row:first-child { border-bottom: 1px solid var(--line); }
.skill-source .row:last-child { border-top: 1px solid var(--line); }
.skill-source .code, .rendered { display: block; min-height: 200px; border: 0; padding: 12px 14px; border-radius: 0; }
.skill-source .code:focus { box-shadow: inset 0 0 0 1px var(--accent); }
.trial { padding: 14px; background: var(--surface-subtle); gap: 10px; }
.trial .run { padding: 7px 12px; background: var(--accent); color: #fff; border-radius: 7px; justify-content: center; max-width: 55%; flex: none; white-space: normal; overflow-wrap: anywhere; }
.trial .run:hover { text-decoration: none; filter: brightness(.94); }
.trial-result { display: flex; gap: 6px; align-items: center; color: #10745e; }
.invalid { color: var(--palette-red); }
.consumers { border-top: 1px solid var(--line); padding-top: 14px; }
.consumers button { justify-self: start; text-align: left; gap: 7px; }
.contract summary { cursor: pointer; font-size: 12px; color: var(--text-secondary); }
.contract summary::-webkit-details-marker { display: none; }
.contract summary svg:last-child { margin-left: auto; }
.contract[open] summary svg:last-child { transform: rotate(90deg); }
.contract pre { padding: 12px; background: var(--surface-subtle); border-radius: 8px; margin: 8px 0 0; white-space: pre-wrap; }
@container editor (max-width: 470px) {
  .configuration { padding: 16px 13px 28px; }
  .group, .trial { padding: 10px; }
  .choose { gap: 8px; }
  .columns { gap: 8px; }
}
@container editor (max-width: 360px) {
  .choose { flex-wrap: wrap; justify-content: flex-end; }
  .configuration { padding-inline: 9px; }
  .columns { grid-template-columns: minmax(0,1fr); }
  .skill-source .row { padding-inline: 8px; }
}
</style>
