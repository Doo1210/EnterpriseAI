<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowDownAZ, Check, ChevronRight, FileCode2, Folder, GitBranch, GitCommitHorizontal, List, ListTree, Minus, Plus, RotateCcw, Sparkles } from 'lucide-vue-next'
import { ElMessage, ElMessageBox } from 'element-plus'
import { usePlatformStore } from '@/stores/platform'
import type { Project } from '@/stores/development'
import { codingFileName, codingTree } from '@/stores/codingWorkbench'
import { stage, staged, unstaged, status, compare, discard, commitChanges, pathsBetween, type Comparison } from '@/studioChanges'
import { reviewChanges } from '@/studioReview'

const { project: p, changes } = defineProps<{ project: Project; changes: string[] }>()
const emit = defineEmits<{ diff: [path: string, scope: Comparison]; open: [path: string, line: number] }>()
const platform = usePlatformStore()
const scm = p.scm
const index = computed(() => staged(p))
const work = computed(() => unstaged(p))
const hidden = ref(new Set<string>())
function toggle(key: string) {
  if (!hidden.value.delete(key)) hidden.value.add(key)
}
const groups = computed(() => ([
  { scope:'index', name:'已暂存', paths:index.value },
  { scope:'work', name:'未暂存', paths:work.value },
] as const).filter(group => group.paths.length).map(group => {
  const [from, to] = compare(p, group.scope)
  const key = (path: string) => scm.sortBy === '名称' ? codingFileName(path) : scm.sortBy === '状态' ? status(from,to,path) : path
  const paths = [...group.paths].sort((a,b) => key(a).localeCompare(key(b)))
  const rows = scm.tree ? codingTree(paths,hidden.value,[]) : paths.map(path => ({ path, folder:false, depth:0, name:codingFileName(path) }))
  return { ...group, rows: rows.map(row => ({ ...row, code:status(from,to,row.path) })) }
}))
function cycleSort() {
  scm.sortBy = scm.sortBy === '路径' ? '名称' : scm.sortBy === '名称' ? '状态' : '路径'
  scm.tree = false
  ElMessage.info('按' + scm.sortBy + '排序')
}
async function restore(paths: string[]) {
  const label = paths.length === 1 ? paths[0] : paths.length + ' 个文件'
  const ok = await ElMessageBox.confirm('放弃「' + label + '」的未暂存修改？新增文件将被移除，已暂存内容保留。', '放弃变更',
    { type:'warning', confirmButtonText:'放弃变更', cancelButtonText:'取消' }).then(() => true).catch(() => false)
  if (ok) discard(p, paths)
}
function suggest() {
  const paths = index.value.length ? index.value : work.value
  const [a,b] = compare(p, index.value.length ? 'index' : 'work')
  const action = { A:'新增', M:'更新', D:'删除' }[status(a,b,paths[0])]
  const subject = paths[0] === 'src/display.json' ? '插件显示配置' : codingFileName(paths[0])
  scm.message = action + subject + (paths.length > 1 ? '等 ' + paths.length + ' 个文件' : '')
}
async function commit() {
  if (!index.value.length) {
    const ok = await ElMessageBox.confirm('将暂存并提交全部 ' + work.value.length + ' 个文件的修改。', '提交全部变更',
      { confirmButtonText:'暂存并提交', cancelButtonText:'取消' }).then(() => true).catch(() => false)
    if (!ok) return
    stage(p, work.value)
  }
  commitChanges(p, platform.currentUser.name)
  ElMessage.success('已提交到本地分支 ' + scm.branch)
}
const review = computed(() => reviewChanges(p))
const checked = ref(false)
watch([() => scm.reviewBase, () => scm.commits[0], () => p.source], () => { checked.value = false }, { deep:true })
const history = computed(() => scm.commits.map((item, i) => ({
  item, parent:scm.commits[i+1], paths:item.id === scm.detail ? pathsBetween(...compare(p,item)) : [],
})))
</script>

<template>
  <section class="tool-body scm" aria-label="源代码管理">
    <div class="tool-title"><strong>源代码管理</strong><span class="tag">本地模拟</span></div>
    <div class="group-title">
      <button :aria-expanded="scm.changesOpen" @click="scm.changesOpen=!scm.changesOpen"><ChevronRight />变更 <small>{{ changes.length }}</small></button>
      <button class="icon-button" :title="'按'+scm.sortBy+'排序，点击切换'" aria-label="切换排序" @click="cycleSort"><ArrowDownAZ /></button>
      <button class="icon-button" :title="scm.tree?'切换为列表':'切换为树'" :aria-label="scm.tree?'切换为列表':'切换为树'" @click="scm.tree=!scm.tree"><component :is="scm.tree ? List : ListTree" /></button>
    </div>
    <div v-if="scm.changesOpen" class="changes">
      <div class="compose">
        <textarea v-model="scm.message" rows="2" placeholder="提交说明" aria-label="提交说明" @keydown.ctrl.enter.prevent="changes.length && scm.message.trim() && commit()" />
        <button class="icon-button" title="AI 生成提交说明（模拟）" aria-label="AI 生成提交说明" :disabled="!changes.length" @click="suggest"><Sparkles /></button>
      </div>
      <button class="theme-primary primary" :disabled="!changes.length || !scm.message.trim()" @click="commit"><Check :size="14" />{{ index.length ? '提交已暂存' : '提交全部' }}{{ changes.length ? ' ('+(index.length || work.length)+')' : '' }}</button>
      <p v-if="!changes.length" class="note">暂无未提交的变更</p>
      <div v-for="group in groups" :key="group.scope">
        <div class="group-title subgroup">
          <button :aria-expanded="!hidden.has(group.name)" @click="toggle(group.name)"><ChevronRight />{{ group.name }} <small>{{ group.paths.length }}</small></button>
          <button v-if="group.scope==='work'" class="icon-button" title="放弃全部未暂存变更" aria-label="放弃全部未暂存变更" @click="restore(group.paths)"><RotateCcw /></button>
          <button class="icon-button" :title="group.scope==='work'?'全部暂存':'全部取消暂存'" :aria-label="group.scope==='work'?'全部暂存':'全部取消暂存'" @click="stage(p,group.paths,group.scope==='index')"><component :is="group.scope==='work'?Plus:Minus" /></button>
        </div>
        <template v-if="!hidden.has(group.name)">
          <div v-for="row in group.rows" :key="row.path" class="file" :style="{paddingLeft: Math.min(40, row.depth*11)+'px'}">
            <button v-if="row.folder" class="path" :aria-expanded="!hidden.has(row.path)" @click="toggle(row.path)"><Folder :size="14"/>{{ row.name }}</button>
            <template v-else>
              <button class="path" :title="row.path" :aria-label="group.name+'差异 '+row.path" @click="emit('diff',row.path,group.scope)">
                <b :class="row.code">{{ row.code }}</b><span>{{ row.name }}</span>
                <em v-if="!scm.tree && row.path.includes('/')">{{ row.path.slice(0,-row.name.length-1) }}</em>
              </button>
              <button v-if="group.scope==='work'" class="icon-button" title="放弃变更" :aria-label="'放弃变更 '+row.path" @click="restore([row.path])"><RotateCcw /></button>
              <button class="icon-button" :title="group.scope==='work'?'暂存':'取消暂存'" :aria-label="(group.scope==='work'?'暂存 ':'取消暂存 ')+row.path" @click="stage(p,[row.path],group.scope==='index')"><component :is="group.scope==='work'?Plus:Minus" /></button>
            </template>
          </div>
        </template>
      </div>
    </div>
    <div class="group-title"><button :aria-expanded="scm.reviewOpen" @click="scm.reviewOpen=!scm.reviewOpen"><ChevronRight />AI 代码审查</button></div>
    <div v-if="scm.reviewOpen" class="review">
      <select v-model="scm.reviewBase" aria-label="审查范围">
        <option>当前变更</option><option value="main">对比 main 分支</option>
      </select>
      <p v-if="scm.reviewBase==='main'" class="note">{{ scm.branch }} 与 main 基线对比，包含未提交修改。</p>
      <button class="secondary" @click="checked=true"><Sparkles :size="14" />查找问题</button>
      <template v-if="checked">
        <p class="note" role="status">{{ !review.paths.length ? '暂无可审查的差异' : '已检查 '+review.paths.length+' 个文件，'+(review.findings.length ? '发现 '+review.findings.length+' 个问题' : '未发现问题') }}</p>
        <button v-for="(f,i) in review.findings" :key="i" class="finding" @click="f.path in p.source ? emit('open',f.path,f.line) : emit('diff',f.path,'work')">
          <b>{{ f.title }}</b><span>{{ f.path }} · 第 {{ f.line }} 行</span>{{ f.tip }}
        </button>
      </template>
    </div>
    <div class="group-title"><button :aria-expanded="scm.historyOpen" @click="scm.historyOpen=!scm.historyOpen"><ChevronRight />提交历史</button></div>
    <section v-if="scm.historyOpen" class="graph">
      <div class="branch"><GitBranch :size="14" />{{ scm.branch }}</div>
      <div v-for="{item,paths,parent} in history" :key="item.id" class="commit">
        <button class="summary" :aria-expanded="scm.detail===item.id" @click="scm.detail=scm.detail===item.id?'':item.id">
          <GitCommitHorizontal :size="17" /><span>{{ item.message }}</span>
          <small>{{ item.author }} · {{ new Date(item.time).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}) }}</small>
        </button>
        <div v-if="scm.detail===item.id" class="detail">
          <span>{{ item.id }}{{ parent ? ' ← '+parent.id : ' · 初始提交' }}</span>
          <button v-for="path in paths" :key="path" class="path" :title="path" @click="emit('diff',path,item)"><FileCode2 :size="13" /><span>{{ path }}</span></button>
        </div>
      </div>
    </section>
  </section>
</template>

<style scoped>
.changes,.review,.graph { padding:9px 10px; }
.compose { position:relative; margin-bottom:6px; }
.compose textarea { display:block; width:100%; resize:vertical; border-radius:6px; border:1px solid var(--line); background:var(--surface); color:var(--text); font:13px/1.5 var(--font-ui); padding:6px 30px 6px 8px; }
.compose .icon-button { position:absolute; top:3px; right:3px; color:var(--accent); }
.group-title.subgroup { margin:6px -5px 2px; background:none; border:0; padding:0 4px 0 0; }
.file,.path,.branch { display:flex; align-items:center; }
.file,.path,.summary,.finding { border:0; border-radius:5px; background:none; color:inherit; }
.file:hover,.detail .path:hover,.summary:hover,.finding:hover { background:var(--surface-pressed); }
.path { flex:1; min-width:0; font-size:12px; gap:6px; text-align:left; padding:6px 4px; }
.path > * { flex:none; }
.path span,.path em { flex:0 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.path em { font-size:11px; color:var(--muted); font-style:normal; }
.M { color:#976014; } .A { color:#008360; } .D { color:var(--palette-red); }
.review .secondary { margin-top:6px; }
.finding { display:grid; gap:4px; width:100%; font-size:12px; text-align:left; line-height:1.5; padding:6px; overflow-wrap:anywhere; }
.finding b { color:#99631f; }
.finding span,.detail { color:var(--muted); }
.branch { gap:6px; margin:2px 4px 6px; color:var(--accent); overflow-wrap:anywhere; }
.commit { position:relative; }
.commit:not(:last-child)::before { content:''; position:absolute; top:16px; bottom:-15px; left:12px; border-left:1px solid var(--line-strong); }
.summary { display:grid; width:100%; grid-template-columns:18px minmax(0,1fr); gap:4px; padding:5px 4px; font-size:12px; text-align:left; overflow-wrap:anywhere; }
.summary svg { color:var(--accent); transform:rotate(90deg); background:var(--studio-side); }
.summary small { grid-column:2; color:var(--muted); font-size:11px; }
.detail { padding:3px 0 6px 25px; font-size:11px; }
.detail .path { width:100%; }
</style>
