<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { Boxes } from 'lucide-vue-next'
import { objectKinds, type HomeObject, type ProjectRow } from './projectHome'

const props = defineProps<{ item: ProjectRow; compactGraph?: boolean }>()
defineEmits<{ edit: [id:string] }>()
const highlighted = computed(() => props.item.activity==='chat' ? props.item.assistantId : props.item.activeId)
const panel = ref<HTMLElement>()
const width = ref(0)
const observer = new ResizeObserver(entries => { width.value = entries[0].contentRect.width })
onMounted(() => { if (panel.value) observer.observe(panel.value) })
onUnmounted(() => observer.disconnect())

// 工作台 → 助理 → 技能和工作流 → 工具。按真实引用排布，未绑定的对象不画连线。
const diagram = computed(() => {
  const { objects, links } = props.item
  if (width.value < (props.compactGraph ? 300 : 410) || !links.length || objects.length > 9) return
  const columns = [
    objects.filter(o => o.kind === 'plugin'),
    objects.filter(o => o.kind === 'assistant'),
    objects.filter(o => o.kind === 'skill' || o.kind === 'flow'),
    objects.filter(o => o.kind === 'tool'),
  ]
  const tools = columns[3]!
  const toolIndex = (o:HomeObject) => tools.findIndex(t => links.some(([from,to]) => from === o.id && to === t.id))
  columns[2]!.sort((a,b) => toolIndex(a) - toolIndex(b))
  if (columns.every(c => c.length) && width.value < 645) columns[2]!.splice(1,0,...columns[3]!.splice(0))
  const layers = columns.filter(c => c.length)
  if (layers.some(group => group.length > 4) || layers.length < 2) return
  const nodeWidth = layers.length === 4 ? 21.7 : layers.length === 3 ? 27 : 36
  const left = nodeWidth/2 + .8
  const end = 100 - left - (layers.length === 3 && !tools.length ? 4 : 0)
  const nodes = layers.flatMap((layer,i) => layer.map((obj,j) => ({
    obj,
    x: left + i * (end-left) / (layers.length-1),
    y: 50 + (j - (layer.length-1)/2) * (layer.length === 4 ? 25 : layer.length === 3 ? 31 : 50),
  })))
  const paths = links.flatMap(([source,target]) => {
    const a = nodes.find(n => n.obj.id === source)
    const b = nodes.find(n => n.obj.id === target)
    if (!a || !b) return []
    const x = (a.x+nodeWidth/2)*10, y=a.y*2.5, t=b.y*2.5
    const z = (b.x-nodeWidth/2)*10
    if (a.x === b.x) {
      return ['M '+x+' '+y+' C '+(x+58)+' '+y+' '+(x+58)+' '+t+' '+x+' '+t]
    }
    // 助理直接使用工具的引用穿过相邻两行之间的留白。
    if (b.x-a.x > 1.5 * (end-left) / (layers.length-1)) {
      return ['M '+x+' '+y+' C '+(x+65)+' '+y+' '+(x+30)+' '+t+' '+(x+85)+' '+t+' H '+z]
    }
    const bend=(x+z)/2
    return ['M '+x+' '+y+' C '+bend+' '+y+' '+bend+' '+t+' '+z+' '+t]
  })
  return { nodes, paths, nodeWidth, dense:layers.some(layer=>layer.length===4) }
})
</script>

<template>
  <div ref="panel" class="preview-canvas" aria-label="项目对象" role="group">
    <div v-if="diagram" class="network" :class="{dense:diagram.dense}">
      <svg viewBox="0 0 1000 250" preserveAspectRatio="none" aria-hidden="true">
        <path v-for="(d,i) of diagram.paths" :key="i" :d="d" vector-effect="non-scaling-stroke"/>
      </svg>
      <button v-for="{obj,x,y} in diagram.nodes" :key="obj.id"
        class="object-node" :class="{highlight:obj.id===highlighted, reused:obj.library}"
        :aria-label="(obj.library?'查看引用':'编辑')+obj.name" :title="obj.library?'在助理配置中查看「'+obj.name+'」':'打开'+obj.name+'配置'" @click="$emit('edit',obj.id)"
        :style="{left:x+'%',top:y+'%',width:diagram.nodeWidth+'%','--tone':objectKinds[obj.kind].color}">
        <i><component :is="objectKinds[obj.kind].icon" :size="17"/></i>
        <span><small>{{obj.type || objectKinds[obj.kind].label}}{{compactGraph ? (obj.library ? ' · 复用' : ' · 待开发') : ''}}</small><b>{{obj.name}}</b></span>
        <em v-if="obj.dirty" title="未保存" />
      </button>
    </div>
    <div v-else-if="item.count" class="compact-objects" :class="{few:item.count<=3}">
      <button v-for="obj in item.objects" :key="obj.id" class="object-node"
        :class="{highlight:obj.id===highlighted}" :style="{'--tone':objectKinds[obj.kind].color}"
        :aria-label="'编辑'+obj.name" :title="'打开'+obj.name+'配置'" @click="$emit('edit',obj.id)">
        <i><component :is="objectKinds[obj.kind].icon" :size="17"/></i>
        <span><small>{{obj.type || objectKinds[obj.kind].label}}</small><b>{{obj.name}}</b></span>
        <em v-if="obj.dirty" title="未保存" />
      </button>
    </div>
    <div v-else class="no-objects"><Boxes :size="24"/>进入项目，创建第一个开发对象</div>
  </div>
</template>

<style scoped>
.preview-canvas { min-width:0; position:relative; container:preview / inline-size; align-self:stretch; display:grid; align-items:center; }
.network { width:100%; position:absolute; inset:0; }
.network>svg { width:100%; height:100%; overflow:visible; position:absolute; inset:0; }
.network path { stroke:color-mix(in srgb,var(--accent) 42%,#ccd9eb); stroke-width:1.5; fill:none }
.object-node {
  display:flex; gap:8px; align-items:center; position:relative; border-radius:10px; color:var(--text);
  border:1px solid #dce4f1; background:var(--surface); padding:10px;
  box-shadow:0 3px 8px #2745820a,0 1px 2px #18396606; min-width:0; text-align:left;
}
.network .object-node { position:absolute; transform:translate(-50%,-50%); height:58px; }
.network.dense .object-node { height:45px; }
.network .object-node.reused { border-color:#91cdbc; background:#f5fffc }
.network .object-node.reused small { color:#14785f }
.object-node span { min-width:0; flex:1 }
.object-node :is(b,small) { display:block; white-space:nowrap; text-overflow:ellipsis; overflow:hidden; line-height:1.5 }
.object-node b { font-size:12.5px; font-weight:560 }
.object-node small { font-size:11px; color:var(--muted) }
.object-node i { width:29px; height:29px; flex:none; color:var(--tone); display:grid; place-items:center; background:color-mix(in srgb,var(--tone) 9%,white); border-radius:8px }
.object-node em { display:block; position:absolute; right:6px; top:6px; width:5px; height:5px; border-radius:50%; background:#d7901f }
.object-node.highlight { border-color:color-mix(in srgb,var(--accent) 65%,white); box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 8%,transparent), 0 4px 10px #2446880a }
.object-node:hover, .object-node:focus-visible { color:var(--accent); border-color:var(--accent); box-shadow:0 5px 16px #234d9820 }
.compact-objects { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); align-content:center; grid-auto-rows:max-content; gap:10px; padding:5px; max-height:228px; overflow:auto; }
.compact-objects:not(.few) { align-content:start }
.no-objects { display:flex; flex-direction:column; gap:9px; color:var(--muted); font-size:13px; align-items:center; justify-content:center; text-align:center; }
@container preview (max-width:724px) {
  .object-node { padding-inline:8px; gap:6px }
  .object-node b { font-size:12px }
  .object-node i { width:23px; height:25px; border-radius:6px }
}
@container preview (max-width:535px) {
  .object-node { padding-inline:6px; gap:5px }
  .network .object-node { height:51px }
  .object-node i { background:none; width:15px }
  .object-node i svg { width:15px }
  .object-node b { font-size:12px }
  .object-node small { font-size:10px }
  .compact-objects { gap:7px }
}
@container preview (max-width:471px) {
  .network .object-node { padding:4px 9px }
  .network .object-node i { position:absolute; left:9px; top:calc(50% - 17px); width:13px; height:15px }
  .network .object-node i svg { width:13px; height:13px }
  .network .object-node small { padding-left:17px }
}
@container preview (max-width:409px) {
  .network .object-node { padding:4px 6px }
  .network .object-node i { left:6px }
  .network .object-node small { display:block }
  .network .object-node b { font-size:11px }
  .compact-objects { grid-template-columns:repeat(2,minmax(0,1fr)); padding:4px; max-height:180px }
  .object-node { padding:6px 8px; border-radius:7px; gap:6px }
  .object-node b { font-weight:500 }
  .object-node small { display:none }
  .no-objects { display:none }
}
</style>
