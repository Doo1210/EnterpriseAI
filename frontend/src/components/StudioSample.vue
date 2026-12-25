<script setup lang="ts">
import { computed, ref } from 'vue'
import { pluginTypes } from '@/pluginProjects'
import type { Project } from '@/stores/development'
import type { BomDisplay } from '@/stores/bomPreview'
const props = defineProps<{ project: Project; display: BomDisplay }>()
// 入口只决定插件的展示位置，调试逻辑由项目创建时使用的源码决定。
const samples = {
  draft: ['测试输入', '检查物料清单'],
  workbench: ['任务名称', '主轴总成工艺检查'],
  session: ['图纸批注', '请核对主轴配合尺寸'],
  resource: ['检索关键词', '加工'],
  connector: ['服务名称', 'ERP 物料服务'],
  tool: ['长度（毫米）', '1250'],
}
const entry = computed(() => pluginTypes[props.project.debugType])
const input = computed({
  get: () => props.project.debugInput,
  set: (value: string) => { props.project.debugInput = value },
})
const result = ref('')
function run() {
  const type = props.project.sampleType
  const value = input.value.trim() || samples[type][1]
  input.value = value
  const response = {
    draft: '已收到「' + value + '」',
    workbench: '已处理「' + value + '」',
    session: '图纸 A-102 已添加批注「' + value + '」',
    resource: ['主轴加工规范', '精密加工参数表', '锻造作业指导书'].filter(item => item.includes(value)).join('、') || '未检索到相关资料',
    connector: value + ' · 已读取服务名称，未连接外部系统',
    tool: Number.isFinite(Number(value)) ? value + ' mm = ' + Number(value) / 1000 + ' m' : '请输入有效数字',
  }
  result.value = response[type]
  if (props.project.debug.debugging) props.project.runs.push(new Date().toLocaleTimeString() + '  ' + result.value)
}
</script>

<template>
  <div class="sample">
    <div class="surface">
      <div class="type"><component :is="entry.icon" :size="20" />{{ entry.name }}</div>
      <h2>{{ display.title }}</h2>
      <p>{{ project.description || pluginTypes[project.sampleType].hint }}</p>
      <label>{{ samples[project.sampleType][0] }}
        <el-input v-model="input" clearable :placeholder="samples[project.sampleType][1]" @keydown.enter="run" />
      </label>
      <el-button type="primary" @click="run">{{ display.compareLabel }}</el-button>
      <div v-if="result" role="status">{{ result }}</div>
    </div>
  </div>
</template>

<style scoped>
.sample { flex:1; overflow:auto; padding:clamp(16px,5vw,72px) 20px; }
.surface { max-width:474px; margin:auto; }
.type { display:flex; align-items:center; gap:8px; color:var(--accent); font-size:13px; }
h2 { font-size:23px; margin-bottom:8px; }
p { color:var(--muted); margin:0; }
label { display:grid; gap:8px; margin:28px 0 16px; }
[role=status] { margin-top:20px; padding:16px; background:var(--surface-muted); border-radius:8px; overflow-wrap:anywhere; }
</style>
