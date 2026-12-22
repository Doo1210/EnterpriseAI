<script setup lang="ts">
import { computed, ref } from 'vue'
import { Search } from 'lucide-vue-next'
import type { ConnectorTool } from '@/connectorTools'

const props = defineProps<{ tools: ConnectorTool[] }>()
const search = ref('')
const matches = computed(() => {
  const term = search.value.trim().toLocaleLowerCase()
  return term ? props.tools.filter(([name, description]) => `${name} ${description}`.toLocaleLowerCase().includes(term)) : props.tools
})
</script>

<template>
  <section class="mcp-tools" aria-label="工具列表">
    <el-input v-if="tools.length > 5" v-model="search" :prefix-icon="Search" clearable
      aria-label="搜索工具" placeholder="搜索工具名称或说明" />
    <ul v-if="matches.length" class="list-scroll">
      <li v-for="[name, description] in matches" :key="name">
        <code>{{ name }}</code>
        <p>{{ description }}</p>
      </li>
    </ul>
    <el-empty v-else :image-size="72" :description="tools.length ? '没有匹配的工具' : '暂无工具'" />
  </section>
</template>

<style scoped>
.mcp-tools { min-width: 0; }
ul { margin: 0; padding: 0; list-style: none; max-height: min(54dvh, 490px); overflow-y: auto; }
li { padding: 15px 6px 15px 0; line-height: 1.6; overflow-wrap: anywhere; }
ul:first-child li:first-child { padding-top: 0; }
li + li { border-top: 1px solid var(--el-border-color-lighter); }
li:last-child { padding-bottom: 4px; }
code { font: 600 14px/1.6 ui-monospace, SFMono-Regular, monospace; color: var(--card-ink, #283957); }
p { margin: 4px 0 0; }
</style>
