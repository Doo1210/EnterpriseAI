<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { ArrowDown, ArrowUp, CodeXml, Minus, Plus, RotateCcw } from 'lucide-vue-next'
import { ElMessageBox } from 'element-plus'
import type { Project } from '@/stores/development'
import { compare, fileDiff, stage, discard, status } from '@/studioChanges'

const { project: p } = defineProps<{ project: Project }>()
const emit = defineEmits<{ open: [path: string, line?: number] }>()
const scope = computed(() => p.scm.comparison)
const path = computed(() => p.diffFile)
const label = computed(() => typeof scope.value === 'object' ? '提交 ' + scope.value.id :
  { work:'未暂存', index:'已暂存', initial:'相对初始版本' }[scope.value])
const result = computed(() => {
  const [from,to] = compare(p, scope.value)
  const a = from.source[path.value], b = to.source[path.value]
  const binary = !!(from.binaries[path.value] || to.binaries[path.value])
  const diff = fileDiff(a,b)
  const wholeFile = binary || status(from,to,path.value) !== 'M'
  const different = a !== b || from.binaries[path.value] !== to.binaries[path.value]
  return { ...diff, wholeFile, binary, different }
})
const cursor = ref(0)
const body = ref<HTMLElement>()
const canEdit = computed(() => result.value.different && (scope.value === 'work' || scope.value === 'index'))
const starts = computed(() => result.value.starts)
function move(delta: number) {
  const n = starts.value.length
  cursor.value = n ? (cursor.value + delta + n) % n : 0
  const el = body.value?.children[starts.value[cursor.value]] as HTMLElement | undefined
  if (body.value && el) body.value.scrollTop = Math.max(0,el.offsetTop-80)
}
watch([scope,path,result], () => nextTick(() => { cursor.value = 0; move(0) }), { immediate:true })
async function apply(revert = false) {
  const file = path.value
  const diff = result.value
  const index = cursor.value
  const undo = scope.value === 'index'
  if (revert) {
    const ok = await ElMessageBox.confirm('将还原 ' + file + (diff.wholeFile ? ' 的未暂存变更。' : ' 中选中的代码块，其他修改保留。'), '还原修改',
      { confirmButtonText:'还原', cancelButtonText:'取消' }).then(() => true).catch(() => false)
    if (!ok || file !== path.value || result.value !== diff) return
  }
  if (diff.wholeFile) {
    if (revert) discard(p,[file])
    else stage(p,[file],undo)
  } else if (revert) p.source[file] = diff.merge(index,false)
  else p.scm.index.source[file] = diff.merge(index,!undo)
  if (!revert && !result.value.different) p.scm.comparison = undo ? 'work' : 'index'
}
</script>
<template>
  <div class="diff-area">
    <div class="diff-heading">
      <span class="title" :title="path">{{ path }} · {{ label }}</span>
      <span class="grow" />
      <template v-if="starts.length">
        <button class="icon-button" :disabled="starts.length<2" title="上一处" aria-label="上一处" @click="move(-1)"><ArrowUp :size="14" /></button>
        <small>{{ cursor+1 }} / {{ starts.length }}</small>
        <button class="icon-button" :disabled="starts.length<2" title="下一处" aria-label="下一处" @click="move(1)"><ArrowDown :size="14" /></button>
      </template>
      <button v-if="canEdit" class="action-link" @click="apply()">
        <component :is="scope==='index'?Minus:Plus" :size="13" />{{ scope==='index'?'取消暂存':'暂存' }}{{ result.wholeFile?'文件':'此块' }}
      </button>
      <button v-if="canEdit && scope==='work'" class="action-link" @click="apply(true)"><RotateCcw :size="13" />还原{{ result.wholeFile?'文件':'此块' }}</button>
      <button class="icon-button" aria-label="查看源文件" title="查看源文件" :disabled="!Object.hasOwn(p.source,path)"
        @click="emit('open',path,result.lines[starts[cursor]]?.right)"><CodeXml :size="16" /></button>
    </div>
    <div v-if="!result.different || result.binary || !starts.length" class="studio-empty">
      {{ !result.different?'暂无代码差异':result.binary?'二进制文件变更':'空文件变更' }}
    </div>
    <div v-else ref="body" class="diff-lines">
      <div v-for="(line,index) in result.lines" :key="index" :class="[line.kind,{marked:starts[cursor]===index}]"
        @click="line.kind!=='same' && (cursor=result.blocks[index])">
        <span>{{ line.left }}</span><span>{{ line.right }}</span><b>{{ line.kind === 'added' ? '+' : line.kind === 'removed' ? '−' : ' ' }}</b>{{ line.text }}
      </div>
    </div>
  </div>
</template>
<style scoped>
.title { overflow-wrap:anywhere; }
.diff-lines { position:relative; }
.diff-lines .marked { box-shadow:inset 3px 0 var(--accent); }
.diff-lines :is(.removed,.added) { cursor:pointer; }
.action-link { display:flex; align-items:center; gap:3px; border:0; background:none; font-size:12px; padding:5px; }
.action-link:hover { background:var(--soft); border-radius:5px; }
</style>
