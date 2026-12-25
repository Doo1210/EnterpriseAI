<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CircleAlert, Terminal, Trash2, X } from 'lucide-vue-next'
import type { Project } from '@/stores/development'
import { projectTree } from '@/projectFiles'

const { project, issues } = defineProps<{ project: Project; issues: { path: string; reason: string }[] }>()
const emit = defineEmits<{ open: [path: string]; build: [] }>()
const body = ref<HTMLElement>()
const panes = ['终端', '问题', '输出'] as const
const text = computed(() => project.dock === '终端' ? project.terminal : project.output)
watch([body, () => text.value.length, () => project.dock], () => {
  if (body.value) body.value.scrollTop = body.value.scrollHeight
}, { flush: 'post' })
function run() {
  const input = project.command.trim()
  if (!input) return
  project.command = ''
  const lines = project.terminal
  lines.push('❯ ' + input)
  if (input === 'clear') lines.length = 0
  else if (input === 'pwd') lines.push('项目空间 / ' + project.name)
  else if (input === 'ls') lines.push(...projectTree(project).map(item => item.path + (item.folder ? '/' : '')))
  else if (/^(pnpm|npm run) build$/.test(input)) emit('build')
  else if (['pnpm test', 'npm test', 'pnpm dev'].includes(input)) {
    if (issues.length) lines.push(...issues.map(issue => '×  ' + issue.path + '  ' + issue.reason))
    else lines.push(input === 'pnpm dev' ? '✓  开发配置已就绪' : '✓  文件和显示配置检查通过，未执行测试脚本')
  } else lines.push((input === 'help' ? '' : '支持的命令  ') + 'pnpm dev   pnpm test   pnpm build   pwd   ls   clear')
}
</script>

<template>
  <section class="dock" aria-label="开发面板">
    <header class="studio-strip">
      <button v-for="tab in panes" :key="tab" :aria-pressed="project.dock === tab" class="page-tab" @click="project.dock = tab">
        <Terminal v-if="tab === '终端'" :size="15" />{{ tab }} <small v-if="tab === '问题'">{{ issues.length }}</small>
      </button>
      <span class="grow" />
      <button v-if="project.dock !== '问题'" class="icon-button" aria-label="清空记录" title="清空记录" @click="text.length = 0"><Trash2 :size="14" /></button>
      <button class="icon-button" aria-label="收起底部面板" title="收起底部面板" @click="project.dock = ''"><X :size="15" /></button>
    </header>
    <div v-if="project.dock === '问题'" class="lines">
      <span v-if="!issues.length">没有发现配置问题</span>
      <button v-for="issue in issues" :key="issue.path" class="issue" @click="emit('open', issue.path)">
        <CircleAlert :size="14" />{{ issue.path }} · {{ issue.reason }}
      </button>
    </div>
    <div v-else ref="body" class="lines">
      <div v-for="(line, n) in text" :key="n" :class="{ pass: line.startsWith('✓'), error: line.startsWith('×') }">{{ line }}</div>
      <label v-if="project.dock === '终端'">❯ <input v-model="project.command" spellcheck="false" autocomplete="off"
        aria-label="终端命令" placeholder="输入 help 查看命令" @keydown.enter="!$event.isComposing && run()" /></label>
      <span v-else-if="!text.length">构建后在这里查看输出</span>
    </div>
  </section>
</template>

<style scoped>
.dock { flex:0 1 var(--dock-size, 20vh); min-height:100px; display:flex; flex-direction:column; container-type:inline-size; background:var(--surface); }
.dock .studio-strip { min-height:36px; gap:2px; padding:0 7px; }
.dock .studio-strip .page-tab { padding:0 9px; min-height:35px; }
.page-tab { min-height:36px; font-size:13px; }
small { font-size:11px; background:var(--surface-muted); border-radius:4px; padding:0 5px; }
.lines { padding:10px 18px; overflow:auto; font:13px/1.8 var(--studio-mono); white-space:pre-wrap; overflow-wrap:anywhere; }
.pass { color:#117b50; }
.issue, .error { color:var(--palette-red); }
.issue { display:flex; gap:8px; background:none; border:0; align-items:center; }
label { display:flex; color:var(--accent); }
input { min-width:0; flex:1; border:0; outline:0; color:var(--text); }
input::placeholder { color:var(--hint); font-size:12px; }
@container (max-width:420px) { .dock .studio-strip .page-tab { padding-inline:5px; } }
</style>
