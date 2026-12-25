<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowRight, ArrowRightLeft, FileText, Plug, Search, MessageSquare, BookOpen, Plus, CircleCheck, CircleAlert } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import type { Project } from '@/stores/development'
import { pluginTypes } from '@/pluginProjects'
import { connect, destinations, getDocuments, queryERP, record, toMeters } from '@/studioRuntime'

const { project:p } = defineProps<{ project:Project }>()
const r = p.runtime
const router = useRouter()
const label = p.sampleType === p.debugType ? p.debugDisplay.compareLabel : pluginTypes[p.debugType].label
const docs = computed(() => getDocuments(p,r.filter))
function search() {
  record(p,'工具调用','检索到 '+docs.value.length+' 份资料',{关键词:r.filter})
}
const selected = computed(() => docs.value.find(doc => doc === r.docs[r.selected]) || docs.value[0])
const adding = ref(false)
const title = ref('')
const text = ref('')
function add() {
  if (!title.value.trim() || !text.value.trim()) return
  r.docs.unshift({ title:title.value.trim(), text:text.value.trim(), kind:'作业指导书', number:'ZY-'+(104+r.docs.length) })
  r.filter = ''
  r.selected = 0
  adding.value = false
  record(p,'工具调用','已添加资料 · ' + title.value,{ 编号:r.docs[0].number })
  title.value = text.value = ''
}
function resetConnection() {
  r.connected = r.failed = false
  r.answer = ''
}
function tryChat() {
  record(p,'控制台','打开测试会话',{ 测试助理:p.name })
  void router.push({query:{view:'chat'}})
}
function test() {
  if (p.debugType === 'tool') r.converted = toMeters(p,r.length)
  else if (p.debugType === 'connector') connect(p)
  else {
    r.answer = '已处理「' + r.code + '」'
    record(p,'工具调用',r.answer)
  }
}
</script>

<template>
  <section v-if="p.debugType === 'resource'" class="library">
    <div class="resource-actions">
      <el-select aria-label="资料分类" v-model="r.scope">
        <el-option v-for="item in destinations.resource.targets" :key="item" :label="item" :value="item" />
      </el-select>
      <el-input v-model="r.filter" aria-label="搜索工艺资料" :prefix-icon="Search" clearable placeholder="搜索名称、编号或内容"
        @change="search" />
      <el-button @click="search">{{ label }}</el-button>
      <el-button :icon="Plus" @click="adding = true">添加资料</el-button>
    </div>
    <div class="library-main">
      <div class="documents">
        <button v-for="doc in docs" :key="doc.number" :aria-pressed="selected===doc"
          @click="r.selected=r.docs.indexOf(doc);record(p,'工具调用','查看资料 · '+doc.title)">
          <FileText :size="19" /><span>{{ doc.title }}<small>{{ doc.number }} · {{ doc.kind }}</small></span>
        </button>
        <p v-if="!docs.length">没有匹配的资料</p>
      </div>
      <article v-if="selected" class="document">
        <small><BookOpen :size="15" />{{ selected.kind }} / {{ selected.number }}</small>
        <h2>{{ selected.title }}</h2><p>{{ selected.text }}</p>
        <div class="reference">
          <el-checkbox v-model="r.referenced" @change="record(p,'控制台',r.referenced?'已引用工艺资料':'已取消引用')">测试助理引用当前分类</el-checkbox>
          <el-button text type="primary" :icon="MessageSquare" @click="tryChat">会话检索</el-button>
        </div>
      </article>
    </div>
    <el-dialog v-model="adding" title="添加测试资料" width="min(460px,94vw)" append-to-body align-center>
      <el-form label-position="top" @submit.prevent="add">
        <el-form-item label="指导书名称"><el-input v-model="title" maxlength="32" /></el-form-item>
        <el-form-item label="内容"><el-input v-model="text" type="textarea" :rows="4" maxlength="1000" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="adding=false">取消</el-button>
        <el-button type="primary" :disabled="!title.trim() || !text.trim()" @click="add">添加</el-button></template>
    </el-dialog>
  </section>
  <section v-else class="form">
    <form v-if="p.debugType === 'tool'" @submit.prevent="test">
      <h2><ArrowRightLeft />长度换算</h2>
      <p>输入毫米数，检查工具返回的米数。</p>
      <div class="units">
        <label>输入参数<el-input v-model="r.length" aria-label="长度（毫米）" clearable inputmode="decimal" @input="r.converted=''"><template #suffix>mm</template></el-input></label>
        <ArrowRight :size="18" />
        <label>返回值<output>{{ r.converted.split(' = ')[1] || '—' }}</output></label>
      </div>
      <div class="buttons"><el-button type="primary" native-type="submit">{{ label }}</el-button>
        <el-button :icon="MessageSquare" @click="tryChat">会话测试</el-button></div>
      <div v-if="r.converted" role="status" :class="{error:!r.converted.includes(' = ')}">{{ r.converted }}</div>
    </form>
    <template v-else-if="p.debugType === 'connector'">
      <form @submit.prevent="test">
        <h2><Plug />连接配置</h2>
        <p>使用模拟 ERP 服务验证认证和查询，无需填写真实凭据。</p>
        <div class="service">
          <label>服务名称<el-input v-model="r.service" clearable aria-label="服务名称" @input="resetConnection" /></label>
          <label>认证方式<el-select v-model="r.authError" aria-label="认证方式" @change="resetConnection">
            <el-option label="测试账号" :value="false" /><el-option label="模拟认证失效" :value="true" />
          </el-select></label>
        </div>
        <div class="buttons"><el-button type="primary" native-type="submit">{{ label }}</el-button>
          <el-button :icon="MessageSquare" :disabled="!r.connected" @click="tryChat">会话查询</el-button></div>
      </form>
      <form v-if="r.connected" class="lookup" @submit.prevent="r.answer=queryERP(p,r.code)">
        <label>物料编码<el-input v-model="r.code" aria-label="物料编码" placeholder="SP-1001" clearable /></label>
        <el-button native-type="submit">查询物料</el-button>
      </form>
      <div v-if="r.answer" role="status" :class="{error:r.failed}"><component :is="r.failed ? CircleAlert : CircleCheck" :size="17" />{{ r.answer }}</div>
    </template>
    <form v-else class="task" @submit.prevent="test">
      <h2>工作台任务</h2>
      <label>任务名称<el-input v-model="r.code" clearable /></label>
      <el-button type="primary" native-type="submit">{{ label }}</el-button>
      <div v-if="r.answer" role="status">{{ r.answer }}</div>
    </form>
  </section>
</template>

<style scoped>
.form { width:min(600px,92%); margin:clamp(24px,6vh,75px) auto; padding-bottom:18px; }
h2, .buttons, .units, .service, .lookup, [role=status], .resource-actions, .reference, small { display:flex; align-items:center; gap:10px; }
h2 { margin:0; font-size:19px; }
h2 svg, .documents svg { color:var(--accent); flex:none; }
p { color:var(--muted); margin:9px 0 22px; font-size:14px; line-height:1.65; }
.form label { flex:1; min-width:0; font-size:13px; font-weight:550; display:grid; gap:8px; }
.form label :deep(.el-input__wrapper),output,.service :deep(.el-select__wrapper) { height:38px; font-weight:400; }
.units,.service,.lookup { align-items:end; gap:14px; margin:20px 0; }
.units > svg { margin-bottom:10px; color:var(--muted); }
output { padding:9px 12px; background:var(--surface-muted); border-radius:6px; overflow:auto; color:var(--accent); font-size:15px; }
.task label { margin:20px 0; }
.lookup { border-top:1px solid var(--line); padding-top:18px; }
.lookup button { height:38px; }
.buttons .el-button { margin:0; }
[role=status] { margin-top:18px; padding:14px; background:#effaf5; color:#137854; font-size:14px; border-radius:8px; overflow-wrap:anywhere; }
[role=status].error { background:#fff2f1; color:var(--palette-red); }
.library { padding:0 var(--page-control-inline) 18px; }
.resource-actions { margin-block:12px 18px; flex-wrap:wrap; }
.resource-actions .el-select { width:145px; }
.resource-actions .el-input { max-width:290px; min-width:145px; flex:1; }
.resource-actions .el-button:last-child { margin-left:auto; }
.library-main { display:grid; grid-template-columns:minmax(220px,30%) 1fr; gap:24px; }
.documents { border-right:1px solid var(--line); padding-right:14px; }
.documents button { border:0; display:flex; width:100%; align-items:center; gap:11px; margin-bottom:6px; text-align:left; padding:14px 12px; background:transparent; border-radius:8px; font-size:14px; color:var(--text); overflow-wrap:anywhere; }
.documents button:hover { background:var(--surface-muted); }
.documents button[aria-pressed=true] { background:var(--soft); color:var(--accent); font-weight:600; }
small { color:var(--muted); font-size:12px; margin-top:6px; font-weight:400; }
.document { padding:10px 0; min-width:0; overflow-wrap:anywhere; }
.document h2 { margin:17px 0; font-size:21px; }
.document p { line-height:2; color:var(--text-secondary); white-space:pre-wrap; }
.reference { flex-wrap:wrap; justify-content:space-between; padding-top:12px; border-top:1px solid var(--line); }
@container (max-width:640px) {
  .library-main { grid-template-columns:1fr; gap:6px; }
  .documents { border:0; padding:0; }
  .service { flex-direction:column; align-items:stretch; }
}
</style>
