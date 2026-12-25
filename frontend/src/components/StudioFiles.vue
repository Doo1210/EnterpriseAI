<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronDown, ChevronRight, ChevronsDownUp, Ellipsis, FilePlus2, FolderPlus, Folder, FolderOpen } from 'lucide-vue-next'
import { codingFileMark, codingTree } from '@/stores/codingWorkbench'
import type { Project, Proposal } from '@/stores/development'
import StudioFileActions from './StudioFileActions.vue'
import { projectTree } from '@/projectFiles'
import StudioTools from './StudioTools.vue'
import StudioSearch from './StudioSearch.vue'
import StudioScm from './StudioScm.vue'
import StudioRun from './StudioRun.vue'
import type { Comparison, StudioTool } from '@/studioChanges'
import type { PluginType } from '@/pluginProjects'
import './projectDialogs.css'

const { project, changes } = defineProps<{ project: Project; changes: string[]; narrow: boolean }>()
const emit = defineEmits<{
  open: [path: string, line?: number, column?: number, length?: number]
  diff: [path: string, patch?: Proposal, scope?: Comparison]
  attach: [path: string]; close: []; tool: [tool: StudioTool]; run: [entry?: PluginType]; stop: []; workspace: []
}>()
const tree = computed(() => codingTree(Object.keys(project.source), new Set(project.closed), project.folders))
const timelineOpen = ref(false)
const history = computed(() => project.history.filter(item => item.path === project.active))
const outlineOpen = ref(false)
const outline = computed(() => (project.source[project.active] || '').split('\n').flatMap((text, i) => {
  const match = text.match(/^\s*(?:export (?:default )?)?(?:async )?(?:function|type|class|interface|const)\s+([\w$]+)|^\s*"([^"]+)"\s*:|^#+ (.+)/)
  return match ? [{ name: match[1] || match[2] || match[3], line: i + 1 }] : []
}))
const actions = ref<InstanceType<typeof StudioFileActions>>()
const menuKey = ref('')
function folder(path: string) {
  const i = project.closed.indexOf(path)
  if (i < 0) project.closed.push(path)
  else project.closed.splice(i, 1)
}
</script>

<template>
  <aside class="explorer" aria-label="项目文件">
    <StudioTools :project="project" :changes="changes" :closable="project.layout === 'agent' && !narrow"
      @choose="emit('tool',$event)" @close="emit('close')" />
    <StudioSearch v-if="project.explorer === '搜索'" :project="project" @open="(...args) => emit('open', ...args)" />
    <StudioScm v-else-if="project.explorer === '源代码管理'" :project="project" :changes="changes"
      @diff="(path,scope) => emit('diff', path, undefined, scope)" @open="(path,line) => emit('open',path,line)" />
    <StudioRun v-else-if="project.explorer === '运行和调试'" :project="project"
      @open="(path,line) => emit('open',path,line)" @run="emit('run',$event)" @stop="emit('stop')" @workspace="emit('workspace')" />
    <div v-else class="tree">
      <header class="studio-strip">
        <strong :title="project.name">{{ project.name }}</strong><span class="grow" />
          <button class="icon-button" title="新建文件" aria-label="新建文件" @click="actions?.edit('file')"><FilePlus2 :size="15" /></button>
          <button class="icon-button" title="新建文件夹" aria-label="新建文件夹" @click="actions?.edit('folder')"><FolderPlus :size="15" /></button>
          <button class="icon-button" title="折叠所有文件夹" aria-label="折叠所有文件夹" @click="project.closed = projectTree(project).filter(it => it.folder).map(it => it.path)">
            <ChevronsDownUp :size="15" />
          </button>
          <button class="icon-button" title="添加项目文件" aria-label="添加项目文件" :aria-expanded="menuKey === '/'" @click="actions?.menu($event)">
            <Ellipsis :size="16" />
          </button>
      </header>
      <div class="items">
          <div v-for="item in tree" :key="item.path" class="tree-row" :class="{ active: project.active === item.path, expanded: menuKey === item.path }"
            @contextmenu.prevent="actions?.menu($event, item.path, item.folder)">
            <button :title="item.path" :aria-expanded="item.folder ? !project.closed.includes(item.path) : undefined"
              :style="{ paddingLeft: 7 + item.depth * 15 + 'px' }" @click="item.folder ? folder(item.path) : emit('open', item.path)">
              <template v-if="item.folder">
                <component :is="project.closed.includes(item.path) ? ChevronRight : ChevronDown" :size="13" />
                <component :is="project.closed.includes(item.path) ? Folder : FolderOpen" :size="15" class="folder" />
              </template>
              <span v-else class="studio-mark" :data-kind="codingFileMark(item.path)">{{ codingFileMark(item.path) }}</span>
              <span class="name">{{ item.name }}</span>
              <small v-if="changes.includes(item.path)" class="modified">{{ Object.hasOwn(project.scm.commits[0].source, item.path) ? 'M' : 'A' }}</small>
            </button>
            <button class="more" :aria-label="item.path + '更多操作'" title="更多操作" :aria-expanded="menuKey === item.path"
              @click="actions?.menu($event, item.path, item.folder)"><Ellipsis :size="15" /></button>
          </div>
          <p v-if="!tree.length">暂无文件，可新建或上传文件。</p>
      </div>
    </div>
    <template v-if="project.explorer === '文件'">
      <button class="outline" :aria-expanded="outlineOpen" @click="outlineOpen = !outlineOpen">
        <component :is="outlineOpen ? ChevronDown : ChevronRight" :size="14" />大纲
      </button>
      <div v-if="outlineOpen" class="items symbols">
        <button v-for="symbol in outline" :key="symbol.line" @click="emit('open', project.active, symbol.line)">
          <span class="name">{{ symbol.name }}</span><small>{{ symbol.line }}</small>
        </button>
        <p v-if="!outline.length">当前文件暂无符号</p>
      </div>
      <button class="outline" :aria-expanded="timelineOpen" @click="timelineOpen = !timelineOpen">
        <component :is="timelineOpen ? ChevronDown : ChevronRight" :size="14" />时间线
      </button>
      <div v-if="timelineOpen" class="items symbols">
        <p v-if="!project.active">选择文件查看保存记录</p>
        <template v-else>
          <button v-if="project.active in project.scm.initial.source" @click="emit('diff', project.active)">与初始版本对比</button>
          <button v-for="(save, n) in history" :key="n" @click="emit('diff', save.path, { before: save.before, after: save.after, status: 'saved' })">
            查看保存内容<small>{{ new Date(save.time).toLocaleTimeString() }}</small>
          </button>
          <p v-if="!history.length">本轮暂无保存记录</p>
        </template>
      </div>
    </template>
    <StudioFileActions ref="actions" v-model="menuKey" :project="project" @open="emit('open', $event)" @attach="emit('attach', $event)" />
  </aside>
</template>

<style scoped>
.explorer { display:flex; flex-direction:column; min-height:0; flex:none; container-type:inline-size; background:var(--studio-side); }
.tree { display:flex; min-height:0; flex-direction:column; flex:1; }
.tree .studio-strip { border-bottom:0; padding:0 6px 0 14px; gap:2px; min-height:34px; }
strong { min-width:0;  font-size:12px; text-overflow:ellipsis; overflow:hidden; white-space:nowrap; }
.outline { border:0; border-top:1px solid var(--line); height:32px; display:flex; align-items:center; gap:5px; background:transparent; color:var(--text-secondary); font-size:12px; font-weight:550; padding:0 10px; flex:none; }
.symbols { max-height:32%; } .symbols small { margin-left:auto; color:var(--muted); }
.items { overflow:auto; padding:4px 6px; }
.items button { display:flex; align-items:center; gap:6px; font-size:13px; text-align:left; width:100%; padding:5px 8px; min-height:28px; color:var(--text-secondary); background:none; border:0; border-radius:5px; }
.items button:hover { background:var(--surface-pressed); }
.tree-row { display:flex; align-items:center; border-radius:5px; position:relative; }
.tree-row:is(:hover,:focus-within,.expanded) { background:var(--surface-pressed); }
.tree-row.active { background:var(--soft); color:var(--accent); }
.tree-row > button:first-child { min-width:0; background:none; padding-right:8px; }
.tree-row.active > button:first-child { color:inherit; }
.tree-row svg,.tree-row .studio-mark { flex:none; }
.items .more { opacity:0; width:23px; min-height:22px; justify-content:center; padding:0; position:absolute; right:3px; }
.tree-row:is(:hover,:focus-within,.expanded) .more { opacity:1; }
.tree-row:is(:hover,:focus-within,.expanded) button:first-child { padding-right:26px; }
.items .more:hover { background:var(--surface); }
@media (hover:none) { .items .more { opacity:1; } .tree-row button:first-child { padding-right:26px; } }
.tree .studio-strip .icon-button { flex:none; width:23px; height:24px; }
.tree .studio-strip .icon-button[aria-expanded=true] { background:var(--surface-pressed); }
.name { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:100%; }
.items .studio-mark { margin-left:19px; }
.folder { color:#7588a0; }
.modified { margin-left:auto; color:#a27116; }
.items p { font-size:12px; margin:10px; color:var(--muted); }
[role="alert"] { color:var(--palette-red); }
@media (max-width: 900px) { .tree { flex:1; } }
</style>
