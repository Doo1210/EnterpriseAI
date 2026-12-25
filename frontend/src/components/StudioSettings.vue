<script setup lang="ts">
import { ElSwitch } from 'element-plus'
import type { StudioSettings } from '@/stores/development'
const { settings } = defineProps<{ settings: StudioSettings }>()
const switches = [
  { key: 'title', label: '显示完整项目标题栏', hint: 'Agent 布局下显示项目名称，关闭后使用紧凑标题栏。' },
  { key: 'status', label: '显示状态栏', hint: '在底部显示文件、光标和个人 dsh 状态。' },
  { key: 'rememberLayout', label: '记住项目上次的布局', hint: '关闭后重新打开项目时使用默认布局。' },
  { key: 'rememberSizes', label: '记住面板大小', hint: '分别保留两种布局下的面板宽度和终端高度。' },
] as const
</script>

<template>
  <section class="prefs" aria-label="界面与交互">
    <div class="pref">
      <div>默认布局<small>新建或导入项目时使用。</small></div>
      <select v-model="settings.layout" aria-label="默认布局"><option value="agent">Agent</option><option value="editor">Editor</option></select>
    </div>
    <div class="pref">
      <div>会话信息密度<small>控制代码修改细节的展示程度。</small></div>
      <select v-model="settings.density" aria-label="会话信息密度"><option>精简</option><option>均衡</option><option>详细</option></select>
    </div>
    <div class="pref">
      <div>代码审查操作位置<small>在差异标签中显示「忽略」和「应用修改」。</small></div>
      <select v-model="settings.floating" aria-label="代码审查操作位置">
        <option :value="false">面包屑</option><option :value="true">悬浮栏</option>
      </select>
    </div>
    <div v-for="row in switches" :key="row.key" class="pref">
      <div>{{ row.label }}<small>{{ row.hint }}</small></div>
      <ElSwitch v-model="settings[row.key]" :aria-label="row.label" />
    </div>
  </section>
</template>

<style scoped>
.pref { display:flex; align-items:center; justify-content:space-between; gap:12px; font-size:14px; padding:15px 0; border-bottom:1px solid var(--line); font-weight:550; }
small { display:block; color:var(--muted); margin-top:4px; font-size:12px; font-weight:400; }
select { font-size:13px; color:var(--text); padding:6px 10px; background:var(--surface); border:1px solid var(--line-strong); border-radius:6px; }
.pref:last-child { border-bottom:none; }
</style>
