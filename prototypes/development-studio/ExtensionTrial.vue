<script setup>
import { computed, ref, watch } from 'vue'
import { PanelRight, LibraryBig, Cable, ArrowDown, CheckCircle2, CircleAlert, Play } from 'lucide-vue-next'
import { issue } from './scenario.mjs'
const props=defineProps({ item: { type:Object, required:true } })
const samples={
  会话扩展:{
    icon:PanelRight,location:'会话侧栏',subject:'主轴套图纸 · B 版',value:'DWG-032',key:'drawingId',
    requirement:'当前会话已选中图纸',blocked:'请先在本会话选中图纸，不能沿用其他会话的选区。',
    ability:'图纸批注工具',outcome:'已为这张图纸生成批注预览。批注仅在本会话显示。',
    note:'扩展自带批注工具和标注指引，随插件一起调试和交付。'
  },
  资源扩展:{
    icon:LibraryBig,location:'助理配置 · 知识库',subject:'工艺标准库',value:'KB-018',key:'libraryId',
    requirement:'助理已引用工艺标准库',blocked:'助理尚未引用该库。请先在助理配置中添加工艺标准库。',
    ability:'知识检索工具',outcome:'已检索到《工艺卡送审规范》第 4 条。',
    note:'本例假设成员已有知识库使用权。知识库独立授权，检索能力由扩展提供。'
  },
  连接器:{
    icon:Cable,location:'企业物料系统',subject:'主轴套 · 材料批次',value:'MAT-205',key:'partId',
    requirement:'已完成个人认证',blocked:'请先在连接器中完成个人认证。',
    ability:'查询物料接口',outcome:'已读取物料 MAT-205 的批次信息。',
    note:'本例假设连接器已开启，认证状态仅影响这次模拟调用。'
  }
}
const sample=computed(()=>samples[props.item.type])
const available=ref(true),ran=ref(false)
const problem=computed(()=>issue(props.item)||(!available.value?sample.value.blocked:
  props.item.key!==sample.value.key?'缺少字段 '+sample.value.key+'，请核对左侧输入字段。':''))
watch(()=>[available.value,props.item.key,props.item.text],()=>ran.value=false)
</script>
<template>
  <div class="spread"><h2>入口预览</h2><small>模拟数据</small></div>
  <section class="surface">
    <div class="titleIcon"><component :is="sample.icon"/>{{sample.location}}</div>
    <p>{{sample.subject}}</p>
    <button class="primary" @click="ran=true"><Play/>{{item.text||'试运行'}}</button>
  </section>
  <label class="require"><input type="checkbox" v-model="available"/>{{sample.requirement}}</label>
  <div class="info"><span>{{item.name}}</span><ArrowDown/><b>{{sample.ability}}</b><code>{{item.key||'缺少字段'}} = {{available?sample.value:'—'}}</code></div>
  <div v-if="ran" aria-live="polite" :class="['verdict',problem?'bad':'ok']">
    <b class="titleIcon"><component :is="problem?CircleAlert:CheckCircle2"/>{{problem?'调用中止':'调用完成'}}</b>
    <p>{{problem||sample.outcome}}</p>
  </div>
  <p class="minor">{{sample.note}}</p>
</template>
<style scoped>
.surface{border-radius:10px;background:#f5f8fd;border:1px solid var(--line);padding:16px;margin-block:18px}
.surface .titleIcon,.require,.info{font-size:13px;color:#50647f}
.surface p{font-size:16px;font-weight:560;margin:14px 0;color:var(--text)}
.require{display:flex;gap:7px;align-items:center}
input{accent-color:var(--accent)}
.info{display:grid;justify-items:center;gap:6px;padding:18px;margin-top:16px;border:1px solid var(--line);border-radius:10px;overflow-wrap:anywhere}
.info svg,.info code{color:var(--accent)}
.info b{color:var(--text)}
</style>
