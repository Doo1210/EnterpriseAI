<script setup>
import { computed, ref } from 'vue'
import { ChevronRight, Settings2, LockKeyhole, Search, X } from 'lucide-vue-next'
import { types } from './project.mjs'
import { capabilityKey, planFor, locationFor } from './debugPlan.mjs'

const props = defineProps({ context:Object, form:Object, plan:Object, icons:Object })
const emit = defineEmits(['open'])
const dialog = ref()
const query = ref('')
const draft = ref()
const preview = computed(()=>draft.value && planFor(props.context,draft.value))
const groups = computed(()=> ['flow','skill','tool'].map(kind => ({
  kind,
  rows:preview.value.options.filter(o=>o.kind===kind && (!o.library || kind!=='tool')),
})))
const extraTools = computed(()=>preview.value?.options.filter(o=>o.library && o.kind==='tool') || [])
const matches = computed(()=>extraTools.value.filter(o=>
  [o.name,o.description,o.group].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())))
const used = o=>preview.value.available.includes(o)
const needed = o=>o.kind==='tool' && !o.library && preview.value.required.has(o.id)
const count = computed(()=>props.plan.available.length)
// 资源库的默认工具单独按需检索，避免把内置清单当成每次请求跳过的步骤。
const skipped = computed(()=>props.plan.skipped.filter(o=>!o.library || o.kind!=='tool'))
function skipReason(o) {
  if (props.plan.manual) return '本次未选择'
  if (o.kind==='skill') return o.trigger?.trim()?'未命中触发词':'按需手动选择'
  if (o.kind==='tool') return '本次路径未依赖'
  return '可手动加入对比'
}
function edit(){
  query.value = ''
  draft.value = { ...props.form, selection:props.form.selection?.slice() ?? null, inputs:{...props.form.inputs} }
  dialog.value.showModal()
}
function change(items,on) {
  const keys = new Set(preview.value.chosen.map(capabilityKey))
  for(const o of items) {
    if (needed(o)) continue
    if (on) keys.add(capabilityKey(o))
    else keys.delete(capabilityKey(o))
  }
  draft.value.selection = [...keys]
}
function apply() {
  const oldFlows = props.plan.flows.map(capabilityKey)
  const nextFlows = preview.value.flows.map(capabilityKey)
  if (oldFlows.length!==nextFlows.length || oldFlows.some((key,i)=>key!==nextFlows[i])) props.form.expected = ''
  if (preview.value.removed.length) draft.value.selection = preview.value.chosen.map(capabilityKey)
  props.form.selection = draft.value.selection
  props.form.inputs = Object.fromEntries(preview.value.available.filter(o=>o.kind==='tool' && !o.library)
    .map(o=>[capabilityKey(o),draft.value.inputs[capabilityKey(o)]]).filter(([,v])=>v?.trim()))
  dialog.value.close()
}
</script>

<template>
  <section class="scope" aria-label="本次调用">
    <header>
      <strong>本次调用</strong>
      <span>{{plan.manual?'手动指定':'自动推荐'}}</span>
      <button class="link" @click="edit"><Settings2/>选择能力</button>
    </header>
    <div class="selected">
      <button v-for="o in plan.available" :key="capabilityKey(o)" :title="o.library?'查看助理的资源库配置':'打开'+o.name"
        @click="emit('open',locationFor(o,context.assistant))">
        <component :is="icons[o.kind]" />{{o.name}}<small v-if="o.library">资源库</small>
      </button>
      <small v-if="!count">尚未选中能力</small>
    </div>
    <p v-if="plan.removed.length || plan.routes.some(r=>r.missing.length)" class="problem">有能力已移除或依赖的工具未开启。</p>
    <p v-else-if="plan.flows.length>1">按工作流分别运行 {{plan.flows.length}} 条路径，可逐条查看结果。</p>
    <p v-else-if="plan.available.some(o=>o.library)">资源库对象只检查引用和可用条件。</p>
    <p v-else-if="!plan.manual && plan.skipped.some(o=>o.kind==='flow')">已推荐一条工作流，可选择多条对比。</p>

    <details v-if="skipped.length" class="skipped">
      <summary><ChevronRight/>未参与的能力（{{skipped.length}}）</summary>
      <div v-for="o in skipped" :key="capabilityKey(o)">
        <button @click="emit('open',locationFor(o,context.assistant))"><component :is="icons[o.kind]"/>{{o.name}}<small v-if="o.library">资源库</small></button>
        <small>{{skipReason(o)}}</small>
      </div>
    </details>
    <dialog ref="dialog" aria-label="选择本次调用" @close="draft=null">
      <div v-if="preview" class="sheet">
        <header><h2>选择本次调用</h2><button aria-label="关闭调用选择" @click="dialog.close()"><X/></button></header>
        <p>从「{{context.assistant.name}}」的可用能力中选择。只影响本次联调，助理配置保持不变。</p>
        <div class="scrollable">
          <section v-for="{kind,rows} in groups" :key="kind">
            <header>
              <component :is="icons[kind]"/><strong>{{types[kind]}}</strong>
              <small>{{rows.filter(used).length}} / {{rows.length}}</small>
              <button v-if="rows.length>1 && rows.some(o=>!needed(o))" class="link" @click="change(rows,!rows.every(used))">{{rows.every(used)?'取消全选':'全选'}}{{types[kind]}}</button>
            </header>
            <p v-if="!rows.length">{{kind==='tool'?'没有开启的项目工具。':'还没有添加'+types[kind]+'。'}}</p>
            <p v-else-if="kind==='flow'">选择多条工作流时，每条分别使用本次选择的技能和各自依赖的工具。</p>
            <p v-else-if="kind==='tool'">自动带入所需工具。可为每个工具指定不同的测试值，留空沿用联调输入。</p>
            <div v-for="o in rows" :key="capabilityKey(o)" class="option">
              <label>
                <input type="checkbox" :aria-label="(o.library?'资源库':'本项目')+types[kind]+' '+o.name" :checked="used(o)" :disabled="needed(o)"
                  @change="change([o],$event.target.checked)" />
                <span>{{o.name}}<small v-if="needed(o)"><LockKeyhole/>{{[...preview.required.get(o.id)].join('、')}} 需要</small>
                  <small v-else-if="o.library && !o.available" class="problem">{{o.reason}}</small>
                  <small v-else-if="o.trigger">触发词　{{o.trigger}}</small>
                </span>
                <em :class="{remote:o.library}">{{o.library?'资源库':'本项目'}}</em>
              </label>
              <button v-if="kind==='tool' && used(o) && o.example && !context.process" class="link" @click="draft.inputs[capabilityKey(o)]=o.example">用示例</button>
              <input v-if="kind==='tool' && used(o)" class="sample-input" v-model="draft.inputs[capabilityKey(o)]"
                :aria-label="o.name+' 测试值'" :placeholder="o.inputKey||'实测值（mm）'"/>
            </div>
            <p v-if="kind==='tool' && preview.routes.some(r=>r.missing.length)" class="problem">还需在助理配置中开启{{[...new Set(preview.routes.flatMap(r=>r.missing))].join('、')}}。</p>
          </section>
          <details v-if="extraTools.length">
            <summary><ChevronRight/>资源库工具 <small>{{extraTools.filter(used).length}} / {{extraTools.length}}</small></summary>
            <div class="search"><Search/><input v-model="query" type="search" aria-label="搜索可调试的资源库工具" placeholder="搜索名称、分类或用途"/><button v-if="query" aria-label="清除搜索" @click="query=''"><X/></button></div>
            <label v-for="o in matches" :key="capabilityKey(o)" class="catalog">
              <input type="checkbox" :checked="used(o)" :disabled="preview.required.has(capabilityKey(o))" :aria-label="'资源库工具 '+o.name" @change="change([o],$event.target.checked)"/>
              <span>{{o.name}}<small :class="{problem:!o.available}">{{o.reason || o.group}}</small></span>
            </label>
            <p v-if="!matches.length">未找到匹配的资源库工具。</p>
          </details>
          <p>资源库对象仅核对授权、引用和挂载条件，不调用服务。</p>
        </div>
        <footer>
          <button class="link" @click="draft.selection=null;draft.inputs={}">恢复自动推荐</button>
          <button @click="dialog.close()">取消</button>
          <button class="apply" :disabled="!preview.available.length" @click="apply">应用范围（{{preview.available.length}}）</button>
        </footer>
      </div>
    </dialog>
  </section>
</template>

<style scoped>
.scope { margin:12px 0 15px;font-size:12.5px }
.scope :is(header,button,footer,label,.option,.search,summary,.selected) { display:flex;align-items:center;gap:7px }
.scope :is(button, input) {font:inherit;min-width:0;color:inherit}
.scope button { border:0;background:none;padding:3px 5px;border-radius:6px }
.scope button:hover {color:var(--accent);background:var(--soft)}
.scope button.link { color:var(--accent);font-size:12px }
.scope svg {width:14px;height:14px;flex:none}
header button:last-child {margin-left:auto}
.scope :is(small,p,header span) {color:var(--muted);font-size:12px;font-weight:400}
.scope p {margin:6px 0 2px;line-height:1.55}
.selected {flex-wrap:wrap;margin-top:6px;gap:5px}
.selected button {background:var(--surface-muted);font-size:12px;gap:4px;text-align:left;overflow-wrap:anywhere}
.selected button svg {width:13px;height:13px}
.scope .problem{color:#b44127}
.scope .skipped {border:0}
.scope .skipped summary {font-weight:400;padding:5px 0;color:var(--muted);font-size:12px}
.skipped div {display:flex;align-items:center;justify-content:space-between;gap:8px}
.skipped div>small {flex:none}
.skipped div button {text-align:left;overflow-wrap:anywhere;font-size:12px}
.scope dialog {padding:0;max-width:none;width:min(580px,94vw);border:0;border-radius:14px;box-shadow:0 18px 64px #20273836;background:var(--surface);color:var(--text)}
.scope dialog::backdrop {background:#18274155}
.sheet {display:flex;flex-direction:column;max-height: min(82dvh,760px);font-size:13px}
.sheet>header {padding:18px 22px 0}
.sheet>header svg {width:18px;height:18px}
.sheet>p {padding:0 22px 14px}
.sheet h2 {font-size:17px;margin:0;font-weight:600}
.scrollable {padding:0 22px 15px;overflow:auto;border-block:1px solid var(--line);overscroll-behavior:contain}
.scrollable section {padding:13px 0}
.scrollable section+section,details {border-top:1px solid var(--line)}
.scrollable header {color:var(--text);margin-bottom:4px}
.scrollable header svg {color:var(--accent)}
.scrollable .option,.catalog {min-height:34px;gap:10px;padding:4px 0}
label {cursor:pointer;min-width:0;flex:1}
label span {overflow-wrap:anywhere}
label small {display:block;font-size:11px}
label small svg {width:11px;height:11px;vertical-align:-1px;margin-right:3px}
label input {accent-color:var(--accent);width:15px;height:15px;flex:none;margin:0}
em {color:var(--accent);font-size:11px;font-style:normal;padding:2px 6px;border-radius:5px;background:var(--soft);white-space:nowrap}
em.remote {color:#147960;background:#ebf8f3}
.sheet input.sample-input {width:30%;border-radius:6px;padding:5px 8px;border:1px solid var(--line-strong)}
summary {list-style:none;cursor:pointer;font-weight:600;padding:14px 0 8px}
summary::-webkit-details-marker {display:none}
details[open] summary svg {transform:rotate(90deg)}
.search {padding:6px 9px;border:1px solid var(--line-strong);border-radius:7px;margin:8px 0}
.search input {outline:none;border:0;flex:1}
.sheet footer {padding:13px 18px;justify-content:flex-end;gap:10px;flex-wrap:wrap}
.sheet footer button {padding:6px 10px}
.sheet footer .link {margin-right:auto;padding-inline:0}
.sheet footer button.apply {background:var(--accent);color:white}
.sheet footer button:disabled {opacity:.45;cursor:not-allowed}
@media(max-width:480px){.scrollable{padding-inline:14px}.sheet footer{padding:10px;gap:4px}.sheet footer button{padding:6px}}
</style>
