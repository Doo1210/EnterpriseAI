<script setup>
import { computed } from 'vue'
import {
  ArrowUpRight, MessageSquareText, Minus, Plus,
} from 'lucide-vue-next'
import { extensionMenuIcon, resourceIcons } from '@/resourceNavigation'
import { issue } from '@/views/developmentTwo/scenario.mjs'

const props = defineProps({
  item: { type: Object, required: true },
  graph: { type: Object, required: true },
})
const emit = defineEmits(['open', 'ask'])
const icons = {
  skill: resourceIcons.技能, tool: resourceIcons.工具, flow: extensionMenuIcon('workflow'),
  assistant: resourceIcons.助理, plugin: resourceIcons.工作台,
}
const abilities = [
  { kind: 'skill', label: '技能', field: 'skillIds' },
  { kind: 'tool', label: '独立工具', field: 'toolIds' },
  { kind: 'flow', label: '工作流', field: 'flowIds' },
]
const attached = a=>props.item[a.field].includes(props.graph[a.kind].id)
function toggle(a) {
  const id = props.graph[a.kind].id
  props.item[a.field] = attached(a) ? props.item[a.field].filter(entry=>entry!==id) : [...props.item[a.field],id]
}
const problem = computed(() => issue(props.item))
</script>

<template>
  <div class="cfg-pane">
    <section class="cfg-form">
      <div class="cfg-head"><strong>人格</strong><small>{{ item.text.length.toLocaleString() }} / 20,000</small></div>
      <textarea v-model="item.text" maxlength="20000" rows="5" aria-label="人格" placeholder="描述助理的职责和执行规则"></textarea>
      <div class="cfg-head cfg-space">
        <strong>项目能力</strong>
        <button class="cfg-link" @click="emit('ask','帮我检查这位助理在送审时需要哪些技能、工具和工作流。')"><MessageSquareText /> 检查配置</button>
      </div>
      <div class="cfg-list">
        <div v-for="a in abilities" :key="a.kind" class="cfg-row cfg-capability">
          <button class="cfg-asset" @click="emit('open',graph[a.kind].id)">
            <span class="cfg-glyph" :class="a.kind"><component :is="icons[a.kind]" /></span>
            <span><small>{{ a.label }}</small><strong>{{ graph[a.kind].name }}</strong></span>
            <ArrowUpRight />
          </button>
          <button v-if="a.kind === 'tool'" class="cfg-switch cfg-push" role="switch" :aria-label="'使用' + graph.tool.name"
            :aria-checked="attached(a)" @click="toggle(a)"><span></span></button>
          <button v-else class="cfg-change cfg-push" :aria-label="(!attached(a) ? '添加' : '移除') + a.label"
            @click="toggle(a)">
            <component :is="!attached(a) ? Plus : Minus" />{{ !attached(a) ? '添加' : '移除' }}
          </button>
        </div>
      </div>
      <button class="cfg-jump" @click="emit('open',graph.plugin.id)"><component :is="icons.plugin" /> 工作台入口 · {{ graph.plugin.name }} <ArrowUpRight /></button>
    </section>

    <div v-if="problem" class="cfg-invalid cfg-error" role="alert">{{ problem }}</div>
  </div>
</template>

<style scoped>
.cfg-pane {
  --cfg-accent: var(--accent, #315edb);
  --cfg-muted: #697587;
  --cfg-line: #dce1eb;
  --cfg-track: #9caec8;
  --cfg-mono: var(--studio-mono, ui-monospace, Menlo, Consolas, monospace);
  container: config / inline-size;
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
  overflow: auto;
  color: var(--text, #202733);
  font-size: 13px;
  line-height: 1.55;
  overflow-wrap: anywhere;
  background: #fff;
}
.cfg-pane * { min-width: 0; }
.cfg-pane :is(button, input, textarea) { font: inherit; color: inherit; }
.cfg-pane button {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  border: 0; background: transparent; padding: 0; text-align: left;
}
.cfg-pane button:focus-visible { outline: 2px solid var(--cfg-accent); outline-offset: 3px; }
.cfg-pane :deep(.lucide) { width: 15px; height: 15px; flex: none; stroke-width: 1.8; }
.cfg-pane strong { font-weight: 590; }
.cfg-pane small { font-size: 12px; color: var(--cfg-muted); }
.cfg-pane code { font-family: var(--cfg-mono); font-size: 12px; }
.cfg-head, .cfg-row { display: flex; align-items: center; gap: 9px; }
.cfg-head { justify-content: space-between; flex-wrap: wrap; }
.cfg-push { margin-left: auto; }
.cfg-pane .cfg-link, .cfg-pane .cfg-jump { font-size: 12px; text-align: left; padding-block: 3px; }
.cfg-pane .cfg-link { color: var(--cfg-accent); }
.cfg-pane .cfg-jump { color: #58667c; justify-content: flex-start; }
.cfg-pane .cfg-jump:hover, .cfg-pane .cfg-asset:hover, .cfg-pane .cfg-link:hover { color: var(--cfg-accent); text-decoration: underline; }
.cfg-glyph { display: inline-grid; place-items: center; width: 29px; height: 29px; border-radius: 7px; flex: none; }
.cfg-glyph :deep(.lucide) { width: 17px; height: 17px; }
.cfg-glyph.flow { background: #eaf0ff; color: #3864d1; }
.cfg-glyph.skill { background: #eeeafe; color: #734ec0; }
.cfg-glyph.tool { background: #e6f5f5; color: #197a86; }
.cfg-glyph.review { background: #fff1db; color: #a86a0a; }
.cfg-glyph.submit { background: #e4f7ee; color: #15815f; }
.cfg-pane .cfg-invalid { color: #b2362a; font-size: 12px; }
.cfg-error { padding: 0 24px 20px; }

.cfg-form { max-width: 760px; padding: 24px 28px; margin: 0 auto; display: grid; gap: 12px; }
.cfg-form label { display: grid; gap: 8px; font-weight: 550; }
.cfg-form :is(input,textarea) {
  width: 100%; padding: 9px 11px; border: 1px solid #d8dfea; background: #fff;
  font-size: 14px; line-height: 1.7; font-weight: 400; border-radius: 8px; outline: none;
}
.cfg-form textarea { resize: vertical; min-height: 64px; }
.cfg-space { margin-top: 7px; }
.cfg-list { border: 1px solid var(--cfg-line); border-radius: 9px; }
.cfg-list > * { padding: 10px 13px; }
.cfg-list > * + * { border-top: 1px solid #edf0f5; }
.cfg-asset > :nth-child(2) { display:grid; gap:1px; }
.cfg-asset > :last-child { margin-left:auto; color:#8694a7; }
.cfg-form :is(input,textarea):focus { border-color:#779be9; box-shadow:0 0 0 3px #356ef112; }
.cfg-pane .cfg-asset { gap: 10px; justify-content: flex-start; }
.cfg-pane .cfg-switch { width: 32px; height: 18px; background: #adb5c0; flex: none; border-radius: 10px; padding: 2px; justify-content: flex-start; }
.cfg-switch span { background: #fff; width: 14px; height: 14px; border-radius: 50%; }
.cfg-pane .cfg-switch[aria-checked=true] { background: #3466d6; justify-content: flex-end; }
.cfg-pane .cfg-change { flex: none; font-size: 12px; color: var(--cfg-muted); padding: 5px; }
.cfg-pane .cfg-change:hover { color: var(--cfg-accent); }
@container config (max-width: 455px) {
  .cfg-form { padding: 12px; }
  .cfg-capability .cfg-asset { gap: 6px; }
  .cfg-list > * { padding-inline: 8px; }
}
</style>
