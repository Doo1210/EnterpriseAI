<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronRight, Pause, Play, Plus, RotateCw, Square, StepForward, X } from 'lucide-vue-next'
import type { Project } from '@/stores/development'
import { pluginTypes, typeKeys, type PluginType } from '@/pluginProjects'
import { destinations, targetFor, targetOptions } from '@/studioRuntime'
import { debugLog, pauseAt } from '@/studioDebug'

const { project: p } = defineProps<{ project: Project }>()
const emit = defineEmits<{ open:[path:string,line:number]; run:[entry?:PluginType]; stop:[]; workspace:[] }>()
const d = p.debugger
const active = computed(() => p.running && p.debug.debugging)
const paused = computed(() => active.value && d.paused)
const entry = computed(() => d.entry ?? (p.type === 'draft' ? undefined : p.type))
const panels = ['断点','变量','监视','调用堆栈','调试日志'] as const
const expanded = ref<string[]>(['断点','调试日志'])
const expression = ref('')
const logs = computed(() => p.debug.logs.map(l => l.time+'  '+l.message))
const values = computed<Record<string,string>>(() => ({
  entry:pluginTypes[p.debugType].name, args:d.activeArgs || '[]', version:p.debug.version, file:d.path, line:String(d.line),
}))
const frames = computed(() => {
  const src = p.source[d.path]?.split('\n').slice(0,d.line).join('\n') || ''
  const name = [...src.matchAll(/function\s+(\w+)/g)].at(-1)?.[1] || 'run'
  const stack = [{ name,path:d.path,line:d.line }]
  if (d.path!=='src/index.ts' && p.source['src/index.ts']) stack.push({name:'run',path:'src/index.ts',line:1})
  return stack
})
function toggle(label:string) {
  if (expanded.value.includes(label)) expanded.value = expanded.value.filter(x=>x!==label)
  else expanded.value.push(label)
}
function pause(step = false) {
  const point = d.breaks.find(b => b.enabled && b.path in p.source)
  const file = paused.value ? d.path : point?.path ?? (p.active || 'src/index.ts')
  if (!Object.hasOwn(p.source,file)) return
  const lines = p.source[file].split('\n')
  let line = paused.value ? d.line : point?.line ?? 1
  if (step) {
    do { line++ } while (line<=lines.length && !lines[line-1].trim())
    if (line>lines.length) return resume()
  }
  pauseAt(p,file,Math.min(line,lines.length))
  emit('open',file,d.line)
  if (!expanded.value.includes('变量')) toggle('变量')
}
function resume() {
  d.paused=false
  debugLog(p,'继续运行')
}
function addWatch() {
  const key=expression.value.trim()
  if (key && !d.watch.includes(key)) d.watch.push(key)
  expression.value=''
}
</script>

<template>
  <section class="tool-body run-tool" aria-label="运行和调试">
    <div class="tool-title"><strong>运行和调试</strong><span class="tag">模拟</span></div>
    <div class="config">
      <label>插件类型
        <select :value="entry || ''" aria-label="插件类型" @change="d.entry=($event.target as HTMLSelectElement).value as PluginType">
          <option disabled value="">请选择插件类型</option>
          <option v-for="key in typeKeys" :key="key" :value="key">{{ pluginTypes[key].name }}</option>
        </select>
      </label>
      <template v-if="entry">
        <div class="note">挂载位置 · {{ destinations[entry].mount }}</div>
        <label>调试目标
          <select :value="targetFor(p,entry,d.target)" aria-label="调试目标" @change="d.target=($event.target as HTMLSelectElement).value">
            <option v-for="option in targetOptions(p,entry)" :key="option">{{ option }}</option>
          </select>
        </label>
        <div v-if="entry !== p.type && p.type !== 'draft'" class="note">运行时将同步修改清单中的插件类型</div>
      </template>
      <label>调试参数<input v-model="d.args" aria-label="调试参数" placeholder="可选，例如 --verbose" /></label>
      <div class="state"><i :class="{active,paused}"/>个人 dsh · {{ paused?'已暂停':active?'已加载':p.running?'已停止调试':'未加载' }}</div>
      <div v-if="active">{{ pluginTypes[p.debugType].name }} · {{ p.debugRelease ? '版本 '+p.debugRelease : '开发版' }} {{ p.debug.version }}</div>
      <div v-if="active && (entry!==p.debugType || d.args!==d.activeArgs || (entry && targetFor(p,entry,d.target)!==p.runtime.target))" class="note">重启调试后应用配置</div>
      <button v-if="!active" class="primary theme-primary" @click="emit('run',entry)"><Play :size="14"/>{{ entry?'启动调试':'配置插件类型' }}</button>
      <template v-else>
        <div class="controls">
          <button class="icon-button" :title="paused?'继续运行':'暂停调试'" :aria-label="paused?'继续运行':'暂停调试'" @click="paused?resume():pause()"><component :is="paused?Play:Pause"/></button>
          <button class="icon-button" :disabled="!paused" title="单步执行" aria-label="单步执行" @click="pause(true)"><StepForward/></button>
          <button class="icon-button" aria-label="重启调试" title="重新构建当前代码并调试" @click="emit('run',entry)"><RotateCw/></button>
          <button class="icon-button stop" aria-label="停止运行" title="停止调试" @click="emit('stop')"><Square fill="currentColor"/></button>
        </div>
        <button class="secondary" @click="emit('workspace')">打开调试页面</button>
      </template>
    </div>
    <template v-for="label in panels" :key="label">
      <div class="group-title"><button :aria-expanded="expanded.includes(label)" @click="toggle(label)">
        <ChevronRight />{{ label }}<small v-if="label==='断点'">{{ d.breaks.length }}</small>
      </button></div>
      <div v-if="expanded.includes(label)" class="details">
        <template v-if="label==='断点'">
          <p v-if="!d.breaks.length" class="note">点击编辑器行号或按 F9 设置断点</p>
          <div v-for="(b,i) in d.breaks" :key="b.path+':'+b.line" class="row">
            <input type="checkbox" v-model="b.enabled" :aria-label="'启用断点 '+b.path+':'+b.line">
            <button class="link" @click="emit('open',b.path,b.line)">{{ b.path }}:{{ b.line }}</button>
            <button class="icon-button" aria-label="移除断点" @click="d.breaks.splice(i,1)"><X/></button>
          </div>
        </template>
        <template v-else-if="label==='调试日志'">
          <p v-if="!logs.length" class="note">启动调试后查看日志</p>
          <div v-for="(row,i) in logs.slice(-25).reverse()" :key="i" class="log">{{ row }}</div>
        </template>
        <template v-else-if="label==='监视'">
          <form class="row" @submit.prevent="addWatch"><input v-model="expression" placeholder="输入变量名" aria-label="监视变量"><button class="icon-button" aria-label="添加监视"><Plus/></button></form>
          <div v-for="(key,i) in d.watch" :key="key" class="row"><span>{{ key }} = {{ paused && Object.hasOwn(values,key)?values[key]:'—' }}</span>
            <button class="icon-button" aria-label="移除监视" @click="d.watch.splice(i,1)"><X/></button>
          </div>
        </template>
        <p v-else-if="!paused" class="note">暂停调试后查看{{ label }}</p>
        <template v-else-if="label==='变量'">
          <div v-for="(value,key) in values" :key="key" class="row"><b>{{ key }}</b> {{ value }}</div>
        </template>
        <template v-else>
          <button v-for="frame in frames" :key="frame.path" class="link" @click="emit('open',frame.path,frame.line)">{{ frame.name }} · {{ frame.path }}:{{ frame.line }}</button>
        </template>
      </div>
    </template>
  </section>
</template>

<style scoped>
.config,.details { display:grid; grid-template-columns:minmax(0,1fr); padding:6px 11px 11px; gap:7px; overflow-wrap:anywhere; }
.details { padding-block:7px; gap:4px; }
.run-tool label { display:grid; gap:5px; color:var(--muted); }
.run-tool input:not([type=checkbox]) { width:100%; min-width:0; color:var(--text); border:1px solid var(--line); border-radius:5px; font-size:12px; padding:6px 8px; }
.state,.controls,.row { display:flex; align-items:center; gap:6px; }
.state { margin-top:3px; font-weight:550; }
.state i { width:7px; height:7px; border-radius:50%; background:var(--hint); }
.state .active { background:#13ad79; }
.state .paused { background:#d99000; }
.controls { justify-content:space-around; background:var(--surface); border:1px solid var(--line); border-radius:6px; padding:3px; }
.controls .stop { color:var(--palette-red); }
.link { text-align:left; background:none; color:var(--accent); border:0; padding:3px 0; font-size:12px; overflow-wrap:anywhere; }
.row .icon-button { margin-left:auto; }
.log { color:var(--muted); font-size:11px; line-height:1.6; padding:2px; }
</style>
