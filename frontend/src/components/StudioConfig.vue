<script setup lang="ts">
import { ChevronRight, FileCode2 } from 'lucide-vue-next'
import type { Project } from '@/stores/development'
import { pluginTypes, typeKeys } from '@/pluginProjects'

defineProps<{ project: Project }>()
defineEmits<{ open: [path: string] }>()
const entry = defineModel<Project['type']>({ required: true })
</script>

<template>
  <dl>
    <dt>项目名称</dt><dd>{{ project.name }}</dd>
    <dt>项目描述</dt><dd>{{ project.description || '暂无描述' }}</dd>
    <dt>当前版本</dt><dd>v{{ project.version }}</dd>
    <dt>开发环境</dt><dd>个人 dsh · 仅可修改当前项目内的文件</dd>
    <dt>默认运行入口</dt>
    <dd>
      <el-select v-model="entry" aria-label="默认运行入口">
        <el-option label="暂不设置" value="draft" />
        <el-option v-for="key in typeKeys" :key="key" :value="key" :label="pluginTypes[key].name" />
      </el-select>
      <p>{{ entry === 'draft' ? '在调试或创建版本时选择入口。' : '调试时默认使用此入口，创建版本时可以另选。' }}</p>
    </dd>
  </dl>
  <template v-for="path in ['manifest.json', 'package.json']" :key="path">
    <button v-if="project.source[path] !== undefined" type="button" class="file-link" @click="$emit('open', path)">
      <FileCode2 :size="16" />{{ path === 'manifest.json' ? '插件清单' : '构建脚本' }}
      <span>{{ path }}</span><ChevronRight :size="15" />
    </button>
  </template>
</template>

<style scoped>
dl { display:grid; grid-template-columns:90px minmax(0, 1fr); gap:20px; margin:8px 0 26px; }
dt,p,.file-link span { color:var(--muted); }
dd { margin:0; overflow-wrap:anywhere; }
p { margin:7px 0 0; font-size:12px; }
.el-select { width:min(100%,225px); }
.file-link { display:flex; gap:8px; align-items:center; width:100%; background:transparent; border:0; border-top:1px solid var(--line); padding:14px 0; color:inherit; }
.file-link span { margin-right:auto; color:var(--muted); }
.file-link:hover { color:var(--accent); }
</style>
