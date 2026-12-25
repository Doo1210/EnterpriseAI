<script setup lang="ts">
import { FileBox, MessageSquarePlus, X } from 'lucide-vue-next'
import type { Project } from '@/stores/development'
import { destinations, drawingPoints as points, record } from '@/studioRuntime'

const { project:p, canAsk } = defineProps<{project:Project; canAsk:boolean}>()
defineEmits<{ summarize: [] }>()
const r = p.runtime
const alternate = r.target === destinations.session.targets[1]
function addNote() {
  const text = r.note.trim()
  if (!text) return
  r.notes.push({ point:r.point,text })
  record(p,'工具调用','已添加批注 · '+points[r.point],{ 图纸:r.target, 内容:text })
  r.note = ''
}
</script>

<template>
  <section class="drawing-panel" aria-label="图纸批注">
    <header>
      <FileBox :size="16" />
      <span class="drawing-name" :title="r.target + '.dwg'">{{ r.target }}.dwg</span>
    </header>
    <div class="drawing">
      <svg viewBox="0 0 520 214" role="img" aria-label="主轴零件图，正视图与端面图">
        <g fill="none" stroke="#456287" stroke-width="1.5">
          <path d="M42 86H120V72H149V52H185V66H279V84H334L338 88V126L334 130H279V148H185V162H149V142H120V128H42L38 124V90Z"/>
          <path d="M120 86V128M149 72V142M185 66V148M279 84V130M334 84V130M42 86V128"/>
          <rect x="205" y="97" :width="alternate?58:48" height="20" rx="10" />
          <circle cx="432" cy="107" r="55"/><circle cx="432" cy="107" r="41"/><circle cx="432" cy="107" r="23"/>
          <path d="M422 67V78H442V67M28 107H350M360 107H504M432 32V182" stroke-dasharray="9 3 2 3" stroke-width="1"/>
          <path d="M38 132V194M338 135V194M38 187H338M34 191L42 183M334 191L342 183M149 47V24M185 47V24M118 31H215M145 35L153 27M181 35L189 27" stroke-width="1"/>
        </g>
        <g fill="#456287" font-size="12"><text x="156" y="24">36</text><text x="178" y="181">300</text><text x="410" y="199">端面图</text></g>
      </svg>
      <button v-for="(name,i) in points" :key="name" class="point" :aria-label="'标记'+name" :aria-pressed="r.point===i"
        :style="{left:[15,35,48][i]+'%',top:[42,34,50][i]+'%'}" @click="r.point=i">{{ i+1 }}</button>
    </div>
    <div class="annotation">
      <h3><MessageSquarePlus :size="16"/>批注 · {{ points[r.point] }} <span>{{ r.notes.length }} 条</span></h3>
      <form @submit.prevent="addNote">
        <el-input v-model="r.note" aria-label="批注内容" placeholder="例如，请核对配合尺寸" maxlength="120" clearable />
        <el-button native-type="submit" type="primary" :disabled="!r.note.trim()">{{ p.sampleType === 'session' ? p.debugDisplay.compareLabel : '添加批注' }}</el-button>
      </form>
      <div v-for="(note,i) in r.notes" :key="i" class="note">
        <b>{{ points[note.point] }}</b>{{ note.text }}
        <button class="icon-button" aria-label="删除批注" @click="r.notes.splice(i,1);record(p,'工具调用','已删除批注')"><X :size="14"/></button>
      </div>

      <el-button class="summarize" :disabled="!canAsk" @click="$emit('summarize')">汇总图纸批注</el-button>
    </div>
  </section>
</template>

<style scoped>
.drawing-panel { flex:1; min-width:0; overflow:auto; color:var(--text); font-size:14px; }
header,form,.note,h3 { display:flex; align-items:center; gap:9px; }
header { min-height:43px; font-weight:600; font-size:13px; }
header > svg { color:var(--accent); flex:none; }
header,.annotation { padding:0 18px; }
.icon-button, h3 span { margin-left:auto; }
h3 span { color:var(--muted); font-size:12px; font-weight:400; }
.summarize { margin-top:16px; }
.drawing-name { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font:inherit; color:inherit; }
.drawing { position:relative; border-block:1px solid var(--line); background-color:#f7faff; background-image:linear-gradient(#d3e1f452 1px, transparent 1px),linear-gradient(90deg,#d3e1f452 1px,transparent 1px); background-size:18px 18px; }
.drawing svg { display:block; width:100%; }
.point { border:2px solid white; width:24px; height:24px; border-radius:50%; position:absolute; transform:translate(-50%,-50%); background:#506b91; color:white; font-size:12px; box-shadow:0 1px 6px #34435c33; }
.point[aria-pressed=true] { background:var(--accent); box-shadow:0 0 0 4px var(--soft); }
h3 { margin:14px 0; font-size:14px; }
.annotation { padding-bottom:12px; }
.note { padding-top:10px; font-size:13px; overflow-wrap:anywhere; }
.note b { color:var(--accent); flex:none; }
</style>
