<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { ArrowUp, ArrowLeft, FileBox, MessageSquarePlus, Sparkles, X, PencilLine } from 'lucide-vue-next'
import type { Project } from '@/stores/development'
import { destinations, getDocuments, queryERP, record, toMeters } from '@/studioRuntime'

const { project:p } = defineProps<{project:Project}>()
const r = p.runtime
const type = p.debugType
const cad = type === 'session'
const transcript = ref<HTMLElement>()
const drawing = ref<HTMLElement>()
const points = ['轴颈','轴肩','键槽']
const alternate = r.target === destinations.session.targets[1]
const prompt = computed(() => {
  if (cad) return '汇总图纸批注'
  if (type === 'connector') return '查询物料 SP-1001'
  if (type === 'tool') return '将 3500 mm 换算为米'
  return r.scope === '全部工艺资料' ? '检索 主轴加工' : '检索 装配'
})
function showDrawing() {
  r.drawingOpen = true
  record(p,'控制台','已打开 ' + r.target)
  nextTick(() => drawing.value?.scrollIntoView({block:'nearest'}))
}
function addNote() {
  const text = r.note.trim()
  if (!text) return
  r.notes.push({ point:r.point,text })
  record(p,'工具调用','已添加批注 · '+points[r.point],{ 图纸:r.target, 内容:text })
  r.note = ''
}
function answer(request:string) {
  if (cad) {
    record(p,'工具调用','读取图纸批注',{图纸:r.target, 数量:r.notes.length})
    return r.notes.length ? r.notes.map(n => points[n.point]+' · '+n.text).join('\n') : '目前没有批注。请打开图纸，选择要标记的位置并填写批注。'
  }
  if (type === 'tool') return toMeters(p,request.match(/-?(?:\d+\.?\d*|\.\d+)/)?.[0] ?? '')
  if (type === 'connector') return queryERP(p,request.match(/[a-z]+-\d+/i)?.[0] || request)
  if (!r.referenced) {
    record(p,'异常','测试助理尚未引用工艺资料')
    return '测试助理尚未引用工艺资料。请返回目录勾选引用后重试。'
  }
  const results = getDocuments(p,request.replace(/^(请)?(检索|查找|查询|搜索)\s*/,''))
  record(p,'工具调用','检索到 '+results.length+' 份资料',{问题:request,分类:r.scope})
  return results.map(doc=>doc.number+' · '+doc.title+'\n'+doc.text).join('\n\n') || '未找到匹配的资料，试试输入资料名称或编号。'
}
function send(request:string) {
  if (!request.trim()) return
  r.thread.push({request:request.trim(),result:answer(request.trim())})
  r.message = ''
  nextTick(()=>transcript.value?.scrollTo({top:transcript.value.scrollHeight}))
}
</script>

<template>
  <div class="chat" :class="{split:cad && r.drawingOpen}">
    <section class="conversation">
      <header><Sparkles :size="16" />测试助理 <span>仅本次调试可见</span>
        <RouterLink v-if="!cad" :to="{query:{view:'direct'}}"><ArrowLeft :size="14"/>返回{{ type === 'tool' ? '直接测试' : type === 'connector' ? '连接配置' : '资料目录' }}</RouterLink>
      </header>
      <div ref="transcript" class="thread">
        <template v-if="cad">
          <div class="question">请打开主轴图纸，准备标记需要复核的位置。</div>
          <p>已打开图纸。选择图上的标记点即可添加批注。</p>
          <button class="file" @click="showDrawing"><FileBox :size="22"/>{{ r.target }}.dwg <PencilLine :size="15"/></button>
        </template>
        <p v-else>{{ type === 'tool' ? '输入毫米数，我会调用换算工具返回米数。' : type === 'connector' ? '输入物料编码，例如 SP-1001 或 BR-2014，查询测试库存。' : '输入关键词或资料编号，检索测试助理引用的工艺资料。' }}</p>
        <template v-for="(turn,index) in r.thread" :key="index">
          <div class="question">{{ turn.request }}</div>
          <p>{{ turn.result }}</p>
        </template>
      </div>
      <button class="suggestion" @click="send(prompt)">{{ prompt }}</button>
      <form class="composer" @submit.prevent="send(r.message)">
        <input v-model="r.message" aria-label="测试消息" :placeholder="cad ? '查看图纸批注…' : '输入测试内容…'"/>
        <button aria-label="发送测试消息" :disabled="!r.message.trim()" class="theme-primary"><ArrowUp :size="16" /></button>
      </form>
    </section>
    <aside v-if="cad && r.drawingOpen" ref="drawing">
      <header><FileBox :size="16" />{{ r.target }}.dwg <button class="icon-button" title="关闭图纸" aria-label="关闭图纸" @click="r.drawingOpen=false"><X :size="16"/></button></header>
      <div class="drawing">
        <svg viewBox="0 0 520 214" role="img" aria-label="主轴零件图，正视图与端面图">
          <g fill="none" stroke="#456287" stroke-width="1.5">
            <path d="M42 86H120V72H149V52H185V66H279V84H334L338 88V126L334 130H279V148H185V162H149V142H120V128H42L38 124V90Z"/>
            <path d="M120 86V128M149 72V142M185 66V148M279 84V130M334 84V130M42 86V128"/>
            <rect x="205" y="97" :width="alternate?58:48" height="20" rx="10" />
            <circle cx="432" cy="107" r="55"/><circle cx="432" cy="107" r="41"/><circle cx="432" cy="107" r="23"/>
            <path d="M422 67V78H442V67M28 107H350M360 107H504M432 32V182" stroke-dasharray="9 3 2 3" stroke-width="1"/>
            <path d="M38 132V194M338 135V194M38 187H338M34 191L42 183M334 191L342 183M149 47V24M185 47V24M118 31H215M145 35L153 27M181 35L189 27" stroke-width="1"/>
          </g>
          <g fill="#456287" font-size="12"><text x="156" y="24">36</text><text x="178" y="181">300</text><text x="410" y="199">端面图</text></g>
        </svg>
        <button v-for="(name,i) in points" :key="name" class="point" :aria-label="'标记'+name" :aria-pressed="r.point===i"
          :style="{left:[15,35,48][i]+'%',top:[42,34,50][i]+'%'}" @click="r.point=i">{{ i+1 }}</button>
      </div>
      <div class="annotation">
        <h3><MessageSquarePlus :size="16"/>批注 · {{ points[r.point] }} <span>{{ r.notes.length }} 条</span></h3>
        <form @submit.prevent="addNote">
          <el-input v-model="r.note" aria-label="批注内容" placeholder="例如，请核对配合尺寸" maxlength="120" clearable />
          <el-button native-type="submit" type="primary" :disabled="!r.note.trim()">{{ p.sampleType === 'session' ? p.debugDisplay.compareLabel : '添加批注' }}</el-button>
        </form>
        <div v-for="(note,i) in r.notes" :key="i" class="note">
          <b>{{ points[note.point] }}</b>{{ note.text }}
          <button class="icon-button" aria-label="删除批注" @click="r.notes.splice(i,1);record(p,'工具调用','已删除批注')"><X :size="14"/></button>
        </div>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.chat { display:grid; flex:1; min-height:340px; grid-template-columns:minmax(0,740px); justify-content:center; grid-template-rows:minmax(0,1fr); color:var(--text); font-size:14px; }
.split { grid-template-columns:minmax(0,1fr) minmax(0,1.1fr); }
.conversation { min-height:0; display:flex; flex-direction:column; padding:0 var(--page-control-inline) 18px; }
header,form,.note,h3,.file,header a { display:flex; align-items:center; gap:9px; }
header { min-height:43px; font-weight:600; font-size:13px; }
header > svg,.file svg { color:var(--accent); }
span { color:var(--muted); font-size:12px; font-weight:400; }
header a, .icon-button, h3 span { margin-left:auto; }
header a { color:var(--accent); font-weight:500; gap:4px; }
.thread { flex:1; overflow:auto; line-height:1.75; overflow-wrap:anywhere; padding:6px 2px 12px; }
.question { width:fit-content; max-width:90%; margin:10px 0 13px auto; background:var(--surface-muted); padding:9px 13px; border-radius:14px 14px 3px 14px; }
p { margin:8px 0 16px; white-space:pre-line; }
.file,.suggestion { color:var(--text-secondary); background:var(--surface); border:1px solid var(--line); border-radius:9px; font-size:13px; }
.file { padding:12px; font-weight:550; }
.file svg:last-child { margin-left:20px; }
.suggestion { align-self:flex-start; padding:5px 10px; font-size:12px; margin-block:8px; }
.file:hover,.suggestion:hover { color:var(--accent); border-color:var(--accent); }
.composer { border:1px solid var(--line-strong); padding:12px; border-radius:14px; }
.composer:focus-within { border-color:var(--accent); }
.composer input { border:0; outline:none; flex:1; min-width:0; font-size:14px; background:none; color:inherit; }
.composer button { border:0; width:30px; height:30px; display:grid; place-items:center; border-radius:50%; }
.composer button:disabled { opacity:.45; }
aside { min-height:0; overflow:auto; border-left:1px solid var(--line); }
aside header,.annotation { padding:0 18px; }
.drawing { position:relative; border-block:1px solid var(--line); background-color:#f7faff; background-image:linear-gradient(#d3e1f452 1px, transparent 1px),linear-gradient(90deg,#d3e1f452 1px,transparent 1px); background-size:18px 18px; }
.drawing svg { display:block; width:100%; }
.point { border:2px solid white; width:24px; height:24px; border-radius:50%; position:absolute; transform:translate(-50%,-50%); background:#506b91; color:white; font-size:12px; box-shadow:0 1px 6px #34435c33; }
.point[aria-pressed=true] { background:var(--accent); box-shadow:0 0 0 4px var(--soft); }
h3 { margin:14px 0; font-size:14px; }
.annotation { padding-bottom:12px; }
.note { padding-top:10px; font-size:13px; overflow-wrap:anywhere; }
.note b { color:var(--accent); flex:none; }
@container (max-width:730px) {
  .split { display:flex; flex-direction:column; min-height:auto; }
  .conversation { min-height:340px; }
  aside { flex:none; border-left:none; border-top:1px solid var(--line); }
}
</style>
