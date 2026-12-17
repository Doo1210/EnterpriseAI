<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { BookOpen, ChevronRight, FileText, FolderOpen, LockKeyhole } from 'lucide-vue-next'
import type { Resource } from '@/stores/platform'
import ConversationMarkdown from '../ConversationMarkdown.vue'
import FilterTabs from '../FilterTabs.vue'

const props = defineProps<{ skill?: Resource; editing: boolean }>()
const instructions = defineModel<string>('instructions', { required: true })
const files = computed(() => props.skill?.skillFiles ?? [])
const folders = computed(() => {
  const groups = new Map<string, string[]>()
  for (const { name } of files.value) {
    const folder = name.split('/').slice(0, -1).join('/')
    if (!groups.has(folder)) groups.set(folder, [])
    groups.get(folder)!.push(name)
  }
  return [...groups]
})
const selected = ref('SKILL.md')
const current = computed(() => files.value.find(file => file.name === selected.value))
const text = computed(() => current.value?.content ?? instructions.value)
const markdown = computed(() => /\.(?:md|markdown)$/i.test(selected.value))
const mode = ref<'preview' | 'source'>('preview')
const editBody = computed(() => props.editing && !current.value)
const modes = computed(() => [
  { label: '预览', value: 'preview' }, { label: editBody.value ? '编辑' : '原文', value: 'source' },
] as const)

watch([selected, () => props.editing], () => { mode.value = 'preview' })
watch(files, () => { if (!current.value) selected.value = 'SKILL.md' })

function resolveFile(href: string) {
  if (!href || /^[a-z][a-z\d+.-]*:|^[#/?]/i.test(href)) return
  const parts = selected.value.split('/').slice(0, -1)
  let relative: string
  try { relative = decodeURIComponent(href.split(/[?#]/)[0]!) } catch { return }
  for (const part of relative.split('/')) {
    if (part === '..') {
      if (!parts.length) return
      parts.pop()
    } else if (part && part !== '.') parts.push(part)
  }
  const path = parts.join('/')
  return path === 'SKILL.md' || files.value.some(file => file.name === path) ? path : undefined
}
</script>

<template>
  <div class="skill-package">
    <aside class="skill-files" aria-label="技能包文件">
      <header><FolderOpen :size="16" aria-hidden="true" /><h2>技能文件</h2></header>
      <p v-if="!skill" class="skill-files-locked"><LockKeyhole :size="14" aria-hidden="true" />无权查看技能文件</p>
      <div v-else class="skill-file-tree">
        <button type="button" :aria-current="!current ? 'true' : undefined" @click="selected = 'SKILL.md'">
          <FileText :size="15" aria-hidden="true" />SKILL.md
        </button>
        <template v-for="[folder, items] in folders" :key="folder">
          <component :is="folder ? 'details' : 'div'" open>
            <summary v-if="folder"><ChevronRight :size="13" aria-hidden="true" /><FolderOpen :size="15" aria-hidden="true" />{{ folder }}</summary>
            <button v-for="path in items" :key="path" type="button" :title="path" :aria-label="path"
              :aria-current="selected === path ? 'true' : undefined" @click="selected = path">
              <FileText :size="15" aria-hidden="true" /><span>{{ path.split('/').at(-1) }}</span>
            </button>
          </component>
        </template>
      </div>
      <label v-if="skill" class="skill-file-select">文件
        <select v-model="selected" class="filter-field" aria-label="切换技能文件">
          <option>SKILL.md</option>
          <option v-for="file in files" :key="file.name">{{ file.name }}</option>
        </select>
      </label>
    </aside>
    <article v-if="skill" class="skill-reader" aria-label="技能文件阅读区">
      <header class="skill-reader-path">
        <FileText :size="16" aria-hidden="true" /><span :title="selected">{{ selected }}</span>
        <small v-if="current && editing">只读</small>
        <FilterTabs v-if="markdown && !current?.encoding" v-model="mode" label="阅读方式" :options="modes" />
      </header>
      <textarea v-if="editBody && mode === 'source'" v-model="instructions" class="skill-editor" aria-label="技能指令"
        placeholder="填写执行步骤、输入要求和输出格式" spellcheck="false" />
      <div v-else :key="selected + mode" class="skill-reader-scroll" tabindex="0" role="region" :aria-label="selected + ' 正文'">
        <div class="skill-reader-body">
          <p v-if="current?.encoding === 'base64'" class="muted">已保留二进制附件，暂不支持预览。</p>
          <p v-else-if="!text.trim()" class="muted">{{ current ? '文件内容为空' : '尚未填写技能指令' }}</p>
          <ConversationMarkdown v-else-if="markdown && mode === 'preview'" :text="text" :resolve-file="resolveFile" @file="selected = $event" />
          <pre v-else>{{ text }}</pre>
          <details v-if="!current && skill.skillMetadata" class="skill-metadata">
            <summary>原始元数据 · 只读</summary>
            <pre>{{ JSON.stringify(skill.skillMetadata, null, 2) }}</pre>
          </details>
        </div>
      </div>
    </article>
    <article v-else class="skill-reader">
      <header class="skill-reader-path"><BookOpen :size="16" aria-hidden="true" /><h2>使用说明</h2></header>
      <div class="skill-reader-scroll">
        <div class="skill-reader-body"><slot name="usage" /></div>
      </div>
    </article>
  </div>
</template>

<style scoped>
.skill-package {
  flex: 1 0 300px; display: grid; grid-template-columns: clamp(185px, 24cqi, 245px) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr); min-height: 300px; border: 1px solid var(--line); border-radius: var(--radius-surface); overflow: clip;
}
.skill-files, .skill-reader { display: grid; grid-template-rows: 48px minmax(0, 1fr); min-width: 0; min-height: 0; }
.skill-files { border-inline-end: 1px solid var(--line); background: var(--surface-muted); }
.skill-files header, .skill-reader-path { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 0 14px; border-bottom: 1px solid var(--line); }
.skill-files header svg, .skill-reader-path svg { flex: none; color: var(--accent); }
.skill-files h2, .skill-reader-path h2 { margin: 0; font-size: 14px; }
.skill-files-locked { display: flex; align-items: center; gap: 7px; align-self: start; margin: 16px; color: var(--muted); font-size: 13px; }
.skill-file-tree { padding: 8px; overflow-y: auto; }
.skill-files button, .skill-files summary { display: flex; align-items: center; gap: 7px; width: 100%; padding: 9px 8px; border: 0; border-radius: 7px; background: transparent; text-align: start; font-size: 13px; overflow-wrap: anywhere; cursor: pointer; }
.skill-files button:hover, .skill-files summary:hover { background: var(--surface-hover); }
.skill-files button[aria-current='true'] { background: var(--soft); color: var(--accent); font-weight: 650; }
.skill-files svg { flex: none; }
.skill-files summary { color: var(--text-secondary); gap: 5px; }
.skill-files summary::-webkit-details-marker { display: none; }
.skill-files details[open] summary svg:first-child { transform: rotate(90deg); }
.skill-files details button { padding-inline-start: 27px; }
.skill-file-select { display: none; }
.skill-reader-path { color: var(--text-secondary); font-size: 13px; }
.skill-reader-path span { font-family: ui-monospace, monospace; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.skill-reader-path small { white-space: nowrap; color: var(--muted); }
.skill-reader-path :deep(.page-segments) { margin-inline-start: auto; flex: none; }
.skill-reader-path :deep(.page-segment) { min-height: 26px; padding: 2px 10px; font-size: 12px; }
.skill-reader-scroll { min-height: 0; overflow: auto; scrollbar-gutter: stable; overflow-anchor: none; }
.skill-reader-scroll:focus-visible { outline-offset: -2px; }
.skill-reader-body { min-width: 0; max-width: 880px; margin-inline: auto; padding: clamp(16px, 3cqi, 32px); font-size: 15px; }
.skill-reader-body :slotted(p) { margin: 0; line-height: 1.75; overflow-wrap: anywhere; }
.skill-reader-body :deep(.conversation-markdown h1) { font-size: 1.38em; }
.skill-reader-body :deep(.conversation-markdown h2) { margin-block: 24px 10px; font-size: 1.17em; }
.skill-reader-body :deep(.conversation-markdown > :first-child) { margin-top: 0; }
.skill-reader-body :deep(.conversation-markdown li + li) { margin-top: 5px; }
.skill-reader-body :deep(.conversation-markdown :is(td,th)) { padding: 8px 14px; font-size: 14px; }
.skill-reader-body > pre, .skill-metadata pre, .skill-editor { margin: 0; font: 13px/1.8 ui-monospace, monospace; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 2; }
.skill-editor { resize: none; padding: 18px 22px; width: 100%; min-height: 0; border: 0; color: var(--text); }
.skill-editor:focus { outline: 1px solid var(--accent); outline-offset: -1px; }
.skill-metadata { margin-top: 26px; padding-top: 14px; border-top: 1px solid var(--line); }
.skill-metadata summary { font-size: 13px; color: var(--muted); cursor: pointer; }
.skill-metadata pre { margin-top: 10px; }
@container (max-width: 620px) {
  .skill-package { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .skill-files { display: block; border-inline-end: 0; }
  .skill-files header, .skill-file-tree { display: none; }
  .skill-files-locked { margin: 0; padding: 12px; border-bottom: 1px solid var(--line); }
  .skill-file-select { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 8px; padding: 9px 12px; border-bottom: 1px solid var(--line); font-size: 13px; }
  .skill-file-select select { min-width: 0; width: 100%; text-overflow: ellipsis; }
  .skill-reader-path { gap: 6px; padding: 0 10px; }
}
</style>
