<script setup lang="ts">
import { ref } from 'vue'
import { ChevronDown, Files, GitFork, Pin, PinOff, PlaySquare, Search, X } from 'lucide-vue-next'
import type { Project } from '@/stores/development'
import { studioTools, type StudioTool } from '@/studioChanges'

const { project, rail, closable } = defineProps<{ project: Project; changes: string[]; rail?: boolean; closable?: boolean }>()
const emit = defineEmits<{ choose: [view: StudioTool]; close: [] }>()
const icons = { 文件: Files, 搜索: Search, 源代码管理: GitFork, 运行和调试: PlaySquare }
const title = (tool: StudioTool) => tool === '文件' ? '项目文件' : tool
const menu = ref<{ hide: () => void }>()
function pin(tool: StudioTool) {
  const pins = project.pinnedTools
  if (pins.includes(tool)) pins.splice(pins.indexOf(tool), 1)
  else pins.push(tool)
}
function choose(tool: StudioTool) {
  menu.value?.hide()
  emit('choose', tool)
}
</script>

<template>
  <nav class="tools" :class="{ vertical: rail, closable }" aria-label="项目工具">
    <button v-for="tool in studioTools.filter(t => project.pinnedTools.includes(t))" :key="tool"
      class="icon-button" :title="title(tool)" :aria-label="title(tool)" :aria-pressed="rail ? undefined : project.explorer === tool"
      @click="choose(tool)">
      <component :is="icons[tool]" :size="16" :stroke-width="1.7" />
      <small v-if="tool === '源代码管理' && changes.length">{{ changes.length }}</small>
    </button>
    <el-popover ref="menu" trigger="click" :placement="rail ? 'right-start' : 'bottom-start'" width="210"
      :show-arrow="false" popper-class="studio-tool-menu">
      <template #reference>
        <button class="icon-button" title="项目工具菜单" aria-label="项目工具菜单"><ChevronDown :size="15" /></button>
      </template>
      <div class="menu-list">
        <div v-for="tool in studioTools" :key="tool" :class="{ current: tool === project.explorer && !rail }">
          <button @click="choose(tool)"><component :is="icons[tool]" :size="15" />{{ title(tool) }}</button>
          <button :aria-label="(project.pinnedTools.includes(tool) ? '取消固定' : '固定') + title(tool)"
            :title="project.pinnedTools.includes(tool) ? '取消固定' : '固定到工具栏'" :aria-pressed="project.pinnedTools.includes(tool)" @click="pin(tool)">
            <Pin v-if="project.pinnedTools.includes(tool)" :size="14" fill="currentColor" />
            <PinOff v-else :size="14" />
          </button>
        </div>
      </div>
    </el-popover>
    <button v-if="closable" class="icon-button close" title="关闭项目文件" aria-label="关闭项目文件" @click="emit('close')"><X :size="15" /></button>
  </nav>
</template>

<style scoped>
.tools { display:flex; align-items:center; gap:3px; flex:none; }
.tools:not(.vertical) { padding:0 7px; height:var(--studio-row); border-bottom:1px solid var(--line); }
.vertical { flex-direction:column; gap:6px; }
.tools .icon-button { padding:0; width:28px; min-width:0; height:28px; position:relative; border-radius:5px; }
.tools button[aria-pressed=true] { color:var(--text); background:var(--surface-pressed); }
.close { margin-left:auto; }
.tools small { position:absolute; right:-2px; bottom:-2px; border-radius:8px; padding:0 3px; background:var(--accent); color:var(--action-ink); font-size:10px; line-height:14px; min-width:14px; }
@container (max-width:207px) {
  .tools:not(.vertical) { gap:1px; padding:0 4px; }
  .tools.closable button { width:25px; }
}
:global(.studio-tool-menu.el-popover) { padding:6px; }
.menu-list > div,.menu-list button { display:flex; align-items:center; }
.menu-list button { gap:10px; height:32px; padding:0 9px; border:none; background:none; color:var(--muted); border-radius:6px; font-size:13px; }
.menu-list button:first-child { flex:1; color:var(--text); }
.menu-list .current button:first-child,.menu-list button[aria-pressed=true] { color:var(--accent); }
.menu-list button:hover { background:var(--surface-hover); }
</style>
