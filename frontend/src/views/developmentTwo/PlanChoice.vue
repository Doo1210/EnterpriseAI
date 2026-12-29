<script setup>
import {computed, onMounted, ref} from 'vue'
import {ArrowRight, Check, Search, X} from 'lucide-vue-next'
import {affected, candidatesFor} from './planChanges.mjs'
import {objectKinds} from './projectHome'

const props=defineProps({from:Object, local:Boolean, catalog:Array, resources:Array, pool:Array, error:String, assistant:Object})
const emit=defineEmits(['apply','cancel'])
const dialog=ref()
const search=ref('')
const selected=ref('')
const kind=objectKinds[props.from.kind].label
const title=props.local?'改为自研':props.from.library?'更换'+kind:'改为复用'
const previous=computed(()=>props.pool.find(o=>o.id===props.from.localId))
const name=ref((props.from.available ? props.from.name : '自研'+kind).slice(0,32))
const duplicate=computed(()=>!previous.value && props.pool.some(o=>o.name.toLowerCase()===name.value.trim().toLowerCase()))
const options=computed(()=>candidatesFor(props.from,props.catalog,props.resources))
const filtered=computed(()=>options.value.filter(o=>[o.name,o.description,o.group,o.source].some(s=>s?.toLowerCase().includes(search.value.trim().toLowerCase()))))
const target=computed(()=>filtered.value.find(o=>o.id===selected.value))
const callers=computed(()=>affected(props.pool,props.from))
const ready=computed(()=>props.local ? previous.value || (name.value.trim()&&!duplicate.value) : target.value)
function apply(){
  if(!ready.value) return
  emit('apply',{key:props.from.library ? props.from.key : props.from.id,library:!!props.from.library,
    resourceId:props.local ? '' : selected.value, name:name.value})
}
onMounted(()=>dialog.value.showModal())
</script>
<template>
  <dialog ref="dialog" class="plan-choice" :aria-label="title" @cancel.prevent="emit('cancel')" @click.self="emit('cancel')">
    <form @submit.prevent="apply">
      <header><strong>{{title}}</strong><button type="button" aria-label="关闭" @click="emit('cancel')"><X :size="18"/></button></header>
      <div class="switch-summary">
        <span><small>{{from.library?'资源库':'本项目'}} · {{kind}}</small>{{from.name}}</span>
        <ArrowRight :size="17"/>
        <span><small>{{local?'本项目':'资源库'}} · {{kind}}</small>{{local ? previous?.name || name || '新建草稿' : target?.name || '选择替代资源'}}</span>
      </div>
      <template v-if="local">
        <p v-if="previous">将恢复「{{previous.name}}」的项目草稿和已有配置。</p>
        <template v-else>
          <label>自研{{kind}}名称<input v-model="name" autofocus maxlength="32" :aria-label="'自研'+kind+'名称'"/></label>
          <p v-if="duplicate" class="error">项目里已有同名对象，请换一个名称。</p>
          <p>创建独立的空白配置，保留资源库原件及其权限。请在项目中完善{{kind}}配置后再试跑。</p>
        </template>
      </template>
      <template v-else>
        <label class="search"><Search :size="15"/><input autofocus type="search" v-model="search" :placeholder="'搜索可用'+kind+'名称或描述'" :aria-label="'搜索可用'+kind" @input="selected=''"/></label>
        <div class="choices" role="radiogroup" :aria-label="'资源库'+kind">
          <label v-for="r in filtered" :key="r.id" :class="{chosen:r.id===selected}">
            <input type="radio" v-model="selected" :value="r.id" :aria-label="r.name"/>
            <span>{{r.name}}<small>{{r.source || r.group}}{{r.description ? ' · '+r.description : ''}}</small></span>
            <Check v-if="r.id===selected" :size="16"/>
          </label>
          <p v-if="!filtered.length" class="none">{{options.length?'没有匹配的'+kind+'，请更换关键词。':'没有其他可用的'+kind+'。已过滤方案中的资源和不可用项。'}}<br v-if="!options.length && from.kind==='flow'"/>{{!options.length && from.kind==='flow'?'请检查工作流授权和资源扩展开关。':''}}</p>
        </div>
        <p v-if="!from.library">原草稿保留在项目对象中，改回自研可恢复。</p>
      </template>
      <div class="impact">
        <b>同步更新</b> {{assistant.name}}{{callers.length?'、'+callers.map(o=>o.name).join('、'):''}}
        <small v-if="from.library && from.kind==='tool'">将在此助理中关闭原工具。{{!local?'同时开启所选工具。':''}}</small>
        <small v-else-if="!local && from.kind==='tool'">将在此助理中开启所选工具。</small>
        <small v-if="!local && callers.length">资源库工具仅检查可用性，工作流试跑用测试输入模拟工具输出。</small>
      </div>
      <p class="error" v-if="error" role="alert">{{error}}</p>
      <footer><button type="button" @click="emit('cancel')">取消</button><button type="submit" :disabled="!ready">{{local ? previous?'恢复并关联':'创建并关联':'确认替换'}}</button></footer>
    </form>
  </dialog>
</template>
<style scoped>
.plan-choice { margin:auto; width:min(480px,calc(100% - 24px)); max-height:92dvh; padding:0; border:0; border-radius:16px; color:var(--text); background:white; box-shadow:0 12px 60px #12285529 }
.plan-choice::backdrop {background:#13234152}
form {display:flex;flex-direction:column;gap:14px;padding:20px;font-size:13px;line-height:1.55;overflow-wrap:anywhere}
header,footer,.switch-summary,.choices label,.search {display:flex;align-items:center;gap:10px}
header {justify-content:space-between;font-size:16px}
button {cursor:pointer;border:0;background:none;font:inherit;color:inherit}
header button {display:grid;place-items:center;padding:4px;color:var(--muted)}
.switch-summary,.impact {padding:12px 14px;background:var(--surface-subtle);border-radius:9px}
span {min-width:0;flex:1}
small,p {display:block;font-size:12px;color:var(--muted);margin:2px 0}
.switch-summary span:last-child,.chosen,.choices svg {color:var(--accent)}
.impact b {margin-right:6px;font-weight:550}
form>label:not(.search) input,.search {display:flex;width:100%;padding:9px 11px;border:1px solid var(--line-strong);border-radius:8px;margin-top:4px}
.search input {flex:1;min-width:0;border:0;outline:none;background:none}
.search:focus-within {border-color:var(--accent)}
.choices {max-height:min(33dvh,280px);overflow:auto;overscroll-behavior:contain;margin:-5px 0}
.choices label {padding:10px;cursor:pointer;border-radius:8px}
.choices label:hover {background:var(--surface-hover)}
.choices label.chosen {background:var(--soft)}
.choices input {accent-color:var(--accent);flex:none}
.none {padding:20px;text-align:center}
.error {color:#be453c}
footer {justify-content:flex-end}
footer button {border-radius:8px;padding:7px 15px;border:1px solid var(--line)}
footer [type=submit] {color:white;background:var(--accent);border-color:var(--accent)}
footer button:disabled {opacity:.45;cursor:default}
</style>
