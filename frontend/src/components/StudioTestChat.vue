<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { ArrowUp, ArrowLeft, Sparkles } from 'lucide-vue-next'
import type { Project } from '@/stores/development'
import { getDocuments, queryERP, record, toMeters } from '@/studioRuntime'

const { project:p } = defineProps<{project:Project}>()
const r = p.runtime
const type = p.debugType
const transcript = ref<HTMLElement>()
const prompt = computed(() => {
  if (type === 'connector') return '查询物料 SP-1001'
  if (type === 'tool') return '将 3500 mm 换算为米'
  return r.scope === '全部工艺资料' ? '检索 主轴加工' : '检索 装配'
})
function answer(request:string) {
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
  <div class="chat">
    <section class="conversation">
      <header><Sparkles :size="16" />测试助理 <span>仅本次调试可见</span>
        <RouterLink :to="{query:{view:'direct'}}"><ArrowLeft :size="14"/>返回{{ type === 'tool' ? '直接测试' : type === 'connector' ? '连接配置' : '资料目录' }}</RouterLink>
      </header>
      <div ref="transcript" class="thread">
        <p>{{ type === 'tool' ? '输入毫米数，我会调用换算工具返回米数。' : type === 'connector' ? '输入物料编码，例如 SP-1001 或 BR-2014，查询测试库存。' : '输入关键词或资料编号，检索测试助理引用的工艺资料。' }}</p>
        <template v-for="(turn,index) in r.thread" :key="index">
          <div class="question">{{ turn.request }}</div>
          <p>{{ turn.result }}</p>
        </template>
      </div>
      <button class="suggestion" @click="send(prompt)">{{ prompt }}</button>
      <form class="composer" @submit.prevent="send(r.message)">
        <input v-model="r.message" aria-label="测试消息" placeholder="输入测试内容…"/>
        <button aria-label="发送测试消息" :disabled="!r.message.trim()" class="theme-primary"><ArrowUp :size="16" /></button>
      </form>
    </section>
  </div>
</template>

<style scoped>
.chat { display:grid; flex:1; min-height:340px; grid-template-columns:minmax(0,740px); justify-content:center; grid-template-rows:minmax(0,1fr); color:var(--text); font-size:14px; }
.conversation { min-height:0; display:flex; flex-direction:column; padding:0 var(--page-control-inline) 18px; }
header,form,header a { display:flex; align-items:center; gap:9px; }
header { min-height:43px; font-weight:600; font-size:13px; }
header > svg { color:var(--accent); }
span { color:var(--muted); font-size:12px; font-weight:400; }
header a { margin-left:auto; color:var(--accent); font-weight:500; gap:4px; }
.thread { flex:1; overflow:auto; line-height:1.75; overflow-wrap:anywhere; padding:6px 2px 12px; }
.question { width:fit-content; max-width:90%; margin:10px 0 13px auto; background:var(--surface-muted); padding:9px 13px; border-radius:14px 14px 3px 14px; }
p { margin:8px 0 16px; white-space:pre-line; }
.suggestion { align-self:flex-start; padding:5px 10px; font-size:12px; margin-block:8px;
  color:var(--text-secondary); background:var(--surface); border:1px solid var(--line); border-radius:9px; }
.suggestion:hover { color:var(--accent); border-color:var(--accent); }
.composer { border:1px solid var(--line-strong); padding:12px; border-radius:14px; }
.composer:focus-within { border-color:var(--accent); }
.composer input { border:0; outline:none; flex:1; min-width:0; font-size:14px; background:none; color:inherit; }
.composer button { border:0; width:30px; height:30px; display:grid; place-items:center; border-radius:50%; }
.composer button:disabled { opacity:.45; }
</style>
