<script setup>
import { ref, nextTick, watch } from 'vue'
import { ArrowUp, ArrowUpRight, ChevronDown, ChevronRight, GitBranch, MessageSquarePlus, RotateCcw, Settings2, Lightbulb } from 'lucide-vue-next'
import { resourceIcons } from '@/resourceNavigation'

const props = defineProps({
  thread: Object, assistant: Object, assistants: Array, examples: Array, traceOpen: Boolean,
})
const emit = defineEmits(['select','new','send','retry','view','configure'])
const log = ref()
const composer = ref()
const suggest = ref(false)
const Bot = resourceIcons.助理

watch(() => [props.thread.id, props.thread.messages.length], async () => {
  suggest.value = false
  await nextTick()
  if (log.value) log.value.scrollTop = log.value.scrollHeight
}, { immediate:true })

function useExample(example) {
  props.thread.input = example
  suggest.value = false
  nextTick(() => composer.value?.focus())
}
function send() {
  if (props.thread.input.trim()) emit('send', props.thread.input)
}
function summary(round) {
  if (round.unmatched) return '未匹配'
  if (round.needsValue) return '待补充'
  if (round.cases.length > 1) return round.cases.filter(c => c.pass).length + ' / ' + round.cases.length + ' 条路径通过'
  return round.pass ? round.cases[0].steps.length + ' 步完成' : '调试失败'
}
</script>

<template>
  <section class="business-chat" aria-label="助理对话联调">
    <header class="test-bar">
      <div class="identity">
        <Bot :size="17"/>
        <span>{{ assistant.name }}</span>
        <template v-if="assistants.length > 1">
          <ChevronDown :size="14"/>
          <select :value="assistant.id" aria-label="切换联调助理" @change="emit('select',$event.target.value)">
            <option v-for="a in assistants" :key="a.id" :value="a.id">{{ a.name }}</option>
          </select>
        </template>
      </div>
      <button title="打开助理配置" aria-label="打开联调助理配置" @click="emit('configure')"><Settings2 :size="16"/></button>
      <div class="grow"/>
      <button v-if="!traceOpen" class="show-trace" @click="emit('view',thread.selectedRound)"><GitBranch :size="14"/>调用过程</button>
      <button title="新建联调会话" aria-label="新建联调会话" @click="emit('new')"><MessageSquarePlus :size="16"/></button>
    </header>
    <div ref="log" class="test-log" role="log">
      <div v-if="!thread.messages.length" class="intro">
        <div class="bot-icon"><Bot :size="24"/></div>
        <h2>和{{ assistant.name }}对话</h2>
        <p>像使用助理一样描述任务，助理将按当前草稿选择能力。</p>
        <button v-for="s of examples" :key="s" class="example" @click="useExample(s)">{{ s }}<ArrowUpRight :size="15"/></button>
        <button v-if="!examples.length" class="example" @click="emit('configure')">配置助理的技能、工具和工作流<ArrowUpRight :size="15"/></button>
      </div>

      <article v-for="m in thread.messages" :key="m.number" class="round">
        <div v-if="m.retryOf" class="retry-from">重试第 {{ m.retryOf }} 轮</div>
        <div class="request">{{ m.message }}</div>
        <div class="speaker"><Bot :size="16"/>{{ m.assistantName }}</div>
        <div class="answer">{{ m.answer }}</div>
        <div class="round-actions">
          <button class="turn-trace" :class="{ warning:!m.pass && !m.unmatched }"
            :aria-pressed="traceOpen && m.number === thread.selectedRound"
            :aria-label="'查看第 ' + m.number + ' 轮调用过程'" @click="emit('view',m.number)">
            <GitBranch :size="14"/>#{{ m.number }} · {{ summary(m) }}<span>调用过程</span><ChevronRight :size="13"/>
          </button>
          <button class="retry-turn" :aria-label="'重试第 ' + m.number + ' 轮'" title="用当前草稿重试这条消息" @click="emit('retry',m)">
            <RotateCcw :size="13"/>重试
          </button>
        </div>
      </article>
    </div>
    <div class="compose" @keydown.esc="suggest=false" @focusout="!$event.currentTarget.contains($event.relatedTarget) && (suggest=false)">
      <div v-if="suggest" class="examples">
        <button class="example" v-for="s of examples" :key="s" @click="useExample(s)">{{ s }}<ArrowUpRight :size="14"/></button>
      </div>
      <textarea ref="composer" v-model="thread.input" rows="2" aria-label="联调消息"
        :placeholder="'给' + assistant.name + '发送消息…'"
        @keydown.enter.exact="if (!$event.isComposing) { $event.preventDefault(); send() }"></textarea>
      <div class="compose-actions">
        <button v-if="examples.length" :aria-expanded="suggest" @click="suggest=!suggest"><Lightbulb :size="15"/>示例</button>
        <div class="grow"></div>
        <small>当前草稿 · 本地模拟</small>
        <button class="submit" title="发送 · Enter" aria-label="发送联调消息" :disabled="!thread.input.trim()" @click="send"><ArrowUp :size="17"/></button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.business-chat { display:flex; flex:1; flex-direction:column; container-type:inline-size; min-height:0; font-size:14px; line-height:1.7; color:var(--text); --pad:clamp(14px,5cqi,32px) }
button, .test-bar, .identity, .speaker, .round-actions, .compose-actions { display:flex; align-items:center; gap:6px }
button { border:0; background:transparent; font:inherit; font-size:12px; color:var(--muted); padding:4px 6px; border-radius:6px; cursor:pointer }
button:hover { background:var(--surface-hover); color:var(--accent) }
svg { flex:none }
.test-bar { flex:none; min-height:var(--studio-row); padding:0 11px 0 17px; border-bottom:1px solid var(--line); gap:4px }
.identity { position:relative; min-width:0; font-size:13px; font-weight:600 }
.identity span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.identity select { position:absolute; inset:0; width:100%; opacity:0; cursor:pointer }
.identity:focus-within { outline:2px solid var(--accent); border-radius:4px }
.test-bar button { flex:none }
.identity svg:first-child, .speaker svg, .show-trace { color:var(--accent) }
.test-log { display:flex; flex-direction:column; min-height:0; flex:1; overflow:auto; padding:20px var(--pad) 0; overscroll-behavior:contain; overflow-wrap:anywhere }
.intro { width:min(100%,405px); margin:auto; padding-bottom:24px }
.bot-icon { display:grid; place-items:center; background:var(--soft); color:var(--accent); width:44px; height:44px; border-radius:13px }
h2 { font-weight:600; font-size:20px; margin:14px 0 3px; line-height:1.5 }
.intro p { font-size:13px; color:var(--muted); margin:0 0 20px }
.example { width:100%; justify-content:space-between; text-align:left; color:var(--text-secondary); font-size:13px; padding:9px 12px; gap:8px; overflow-wrap:anywhere }
.intro .example { border:1px solid var(--line); border-radius:9px; margin-top:8px }
.example:hover { border-color:var(--line-strong); color:var(--accent) }
.example svg { color:var(--hint) }
.round { width:min(100%,680px); margin:0 auto; padding-bottom:26px }
.request { margin:0 0 15px auto; max-width:94%; width:fit-content; white-space:pre-wrap; border-radius:14px 14px 4px 14px; background:#f0f3f9; color:#24324b; padding:9px 14px }
.retry-from { text-align:right; font-size:12px; color:var(--muted); padding-bottom:5px }
.speaker { color:var(--muted); font-size:12px; margin-bottom:5px }
.answer { white-space:pre-line; color:#293246; line-height:1.8 }
.round-actions { margin-top:10px; flex-wrap:wrap }
.turn-trace { border:1px solid var(--line); padding:4px 8px }
.turn-trace span { margin-left:3px }
.turn-trace[aria-pressed=true],.turn-trace:hover { border-color:transparent; background:var(--soft); color:var(--accent) }
.turn-trace.warning { color:#ad4a22; background:#fff4eb; border-color:#ffe4ce }
.compose { flex:none; position:relative; padding:11px 12px 9px; border:1px solid #cdd5e0; border-radius:14px; width:min(calc(100% - var(--pad) * 2),680px); margin:8px auto 18px; box-shadow:0 3px 12px #123a6f08 }
.compose:focus-within { border-color:#7d9beb }
.compose textarea { resize:none; display:block; width:100%; padding:0 2px; outline:none; font:inherit; font-size:13.5px; line-height:1.7; border:0; color:inherit; background:none; margin:0 0 5px }
.compose textarea::placeholder { color:var(--hint) }
.compose small { color:var(--muted); font-size:11.5px; margin-right:4px; white-space:nowrap }
.submit { border-radius:50%; width:30px; height:30px; justify-content:center; color:white; background:var(--accent) }
.submit:hover { color:white; background:#244fc6 }
.submit:disabled { cursor:default; background:#e9ecf2; color:#8794a6 }
.examples { position:absolute; bottom:calc(100% + 6px); left:0; width:min(360px,100%); padding:5px; border:1px solid var(--line); border-radius:10px; background:white; box-shadow:0 5px 20px #16274814; max-height:34vh; overflow:auto }
@container (max-width:330px) {
  .turn-trace { gap:3px; padding:4px }
  .round-actions { gap:3px }
  .compose { padding-inline:8px }
  .compose small { font-size:11px }
}
</style>
