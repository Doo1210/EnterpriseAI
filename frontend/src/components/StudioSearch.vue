<script setup lang="ts">
import { computed } from 'vue'
import { CaseSensitive, ChevronDown, ChevronRight, Ellipsis, Regex, ReplaceAll, WholeWord, X } from 'lucide-vue-next'
import { ElMessageBox, ElMessage } from 'element-plus'
import type { Project } from '@/stores/development'

const { project } = defineProps<{ project: Project }>()
const emit = defineEmits<{ open: [path: string, line: number, column: number, length: number] }>()
const opt = project.searchOptions
const switches = [
  { id: 'matchCase', icon: CaseSensitive, name: '区分大小写' },
  { id: 'word', icon: WholeWord, name: '全字匹配' },
  { id: 'regex', icon: Regex, name: '正则表达式' },
] as const
function escape(value: string) { return value.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&') }
function globs(value: string) {
  return value.split(/[,，]/).map(s => s.trim()).filter(Boolean).map(pattern => {
    const parts = pattern.split(/(\*\*\/|\*\*|\*|\?)/)
    const source = parts.map(s => s === '**/' ? '(?:.*/)?' : s === '**' ? '.*' : s === '*' ? '[^/]*' : s === '?' ? '[^/]' : escape(s)).join('')
    return new RegExp((pattern.includes('/') ? '^' : '(?:^|/)') + source + (pattern.endsWith('/') ? '' : '(?:/|$)'))
  })
}
const results = computed(() => {
  const files: { path: string; line: number; column: number; length: number; label: string }[] = []
  const updates: { path: string; before: string; after: string }[] = []
  let count = 0
  const term = project.search
  if (!term) return { files, updates, count }
  const include = globs(opt.include), exclude = globs(opt.exclude)
  try {
    const pattern = opt.regex ? term : escape(term)
    const re = new RegExp(opt.word ? '(?<![\\p{L}\\p{N}_])(?:' + pattern + ')(?![\\p{L}\\p{N}_])' : pattern, opt.matchCase ? 'gu' : 'giu')
    for (const [path, before] of Object.entries(project.source)) {
      if (project.binaries[path] || (include.length && !include.some(r => r.test(path))) || exclude.some(r => r.test(path))) continue
      const previous = count
      const after = before.split('\n').map((line, n) => {
        let matched = false
        for (const hit of line.matchAll(re)) {
          if (!hit[0].length) throw Error('请使用能匹配非空文本的表达式。')
          if (!matched && files.length < 200) files.push({ path, line:n+1, column:hit.index, length:hit[0].length, label:line.slice(Math.max(0,hit.index-32),hit.index+80).trim() })
          count++
          matched = true
        }
        return matched && opt.replacing ? line.replace(re, opt.regex ? opt.replacement : opt.replacement.replaceAll('$', '$$$$')) : line
      }).join('\n')
      if (previous !== count) updates.push({ path, before, after })
      else if (!opt.regex && !opt.word && files.length < 200 && re.test(path)) files.push({ path, line:0, column:0, length:0, label:'文件名匹配' })
      re.lastIndex = 0
    }
    return { files, updates, count }
  } catch (e) { return { files:[], updates:[], count:0, error:e instanceof SyntaxError ? '正则表达式无效' : (e as Error).message } }
})
async function replace() {
  const batch = results.value
  const range = (opt.include || '整个项目') + (opt.exclude ? '，排除 ' + opt.exclude : '')
  const ok = await ElMessageBox.confirm('范围为' + range + '，共 ' + batch.updates.length + ' 个文件、' + batch.count + ' 处匹配。将「' + project.search +
    '」替换为' + (opt.replacement ? '「' + opt.replacement + '」' : '空文本') + '，可在源代码管理查看差异。', '全部替换',
    { confirmButtonText:'确认替换', cancelButtonText:'取消' }).then(() => true).catch(() => false)
  if (!ok) return
  if (results.value !== batch) return ElMessage.warning('内容或范围已改变，请重新检查。')
  batch.updates.forEach(f => { project.source[f.path] = f.after })
  ElMessage.success('已替换 ' + batch.count + ' 处')
}
</script>

<template>
  <section class="tool-body search-tool" aria-label="项目搜索">
    <div class="tool-title"><strong>搜索</strong>
      <button class="icon-button" title="包含与排除文件" aria-label="文件范围" :aria-expanded="opt.ranges" @click="opt.ranges=!opt.ranges"><Ellipsis :size="16" /></button>
    </div>
    <div class="fields">
      <div class="search-row">
        <button class="icon-button" title="切换替换" aria-label="切换替换" :aria-expanded="opt.replacing" @click="opt.replacing=!opt.replacing"><component :is="opt.replacing ? ChevronDown : ChevronRight" :size="14" /></button>
        <div class="field"><input v-model="project.search" aria-label="搜索项目内容" placeholder="搜索">
          <button v-if="project.search" aria-label="清除搜索" @click="project.search=''"><X :size="12" /></button>
        </div>
      </div>
      <div class="search-row options">
        <button v-for="s in switches" :key="s.id" :title="s.name" :aria-label="s.name" class="icon-button" :aria-pressed="opt[s.id]" @click="opt[s.id]=!opt[s.id]"><component :is="s.icon" :size="15" /></button>
      </div>
      <div v-if="opt.replacing" class="search-row">
        <div class="field"><input v-model="opt.replacement" aria-label="替换为" placeholder="替换为">
          <button v-if="opt.replacement" aria-label="清除替换内容" @click="opt.replacement=''"><X :size="12" /></button>
        </div>
        <button class="icon-button" aria-label="全部替换" title="全部替换" :disabled="!results.count" @click="replace"><ReplaceAll :size="16" /></button>
      </div>
      <template v-if="opt.ranges">
        <label>包含文件<el-input v-model="opt.include" size="small" placeholder="src/**, *.ts" clearable /></label>
        <label>排除文件<el-input v-model="opt.exclude" size="small" placeholder="tests/**" clearable /></label>
      </template>
      <button v-else-if="opt.include || opt.exclude" class="secondary" @click="opt.ranges=true">已限制文件范围</button>
    </div>
    <p v-if="results.error" class="note error">{{ results.error }}</p>
    <p v-else-if="project.search" class="note">{{ results.count }} 处匹配 · {{ results.updates.length }} 个文件{{ results.files.length === 200 ? ' · 仅显示前 200 行' : '' }}</p>
    <button v-for="f in results.files" :key="f.path+':'+f.line" class="hit" @click="emit('open',f.path,f.line,f.column,f.length)">
      <b>{{ f.path }}{{ f.line ? ' · ' + f.line : '' }}</b><span>{{ f.label }}</span>
    </button>
  </section>
</template>

<style scoped>
.fields { padding:0 9px; display:grid; gap:5px; }
.search-row,.field { display:flex; align-items:center; min-width:0; gap:3px; }
.options { justify-content:flex-end; }
.field { flex:1; padding:4px; border:1px solid var(--line); border-radius:5px; background:var(--surface); }
.field:focus-within { border-color:var(--accent); }
.field input { min-width:0; flex:1; outline:none; color:inherit; }
.field input,.field button { background:none; border:0; font-size:13px; }
.field button { padding:0; color:var(--muted); }
.fields label { color:var(--muted); line-height:1.9; }
.hit { display:grid; width:100%; gap:4px; text-align:left; background:none; border:0; padding:7px 12px; font-size:12px; color:var(--muted); }
.hit:hover { background:var(--surface-pressed); }
.hit b { font-weight:550; color:var(--text); }
.hit > * { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
</style>
