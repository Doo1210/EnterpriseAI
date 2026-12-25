<script setup lang="ts">
import { Check } from 'lucide-vue-next'
import type { Layout } from '@/stores/development'
const layout = defineModel<Layout>({ required: true })
const layouts = [{ id: 'agent', title: 'Agent' }, { id: 'editor', title: 'Editor' }] as const
</script>

<template>
  <div class="layouts" role="group" aria-label="窗口布局">
    <button v-for="item in layouts" :key="item.id" :aria-pressed="layout === item.id"
      :aria-label="item.title" @click="layout = item.id">
      <span class="thumbnail" :class="'mini-' + item.id" aria-hidden="true">
        <i class="side"></i><i class="code"></i><i class="chat"></i>
      </span>
      <span class="caption">{{ item.title }}<Check v-if="layout === item.id" :size="13" /></span>
    </button>
  </div>
</template>

<style scoped>
.layouts { display:flex; gap:9px; }
button { flex:1; background:var(--surface); border:1px solid var(--line-strong); border-radius:8px; padding:8px 10px 5px; color:var(--text-secondary); font-size:13px; }
button[aria-pressed=true],button:hover { border-color:var(--accent); color:var(--accent); background:var(--soft); }
.caption { display:flex; align-items:center; justify-content:center; gap:4px; margin-top:5px; }
.thumbnail { height:49px; overflow:hidden; display:flex; border:1px solid #c3cbd7; background:white; border-radius:4px; gap:1px; background-color:#dce2eb; }
i { display:block; position:relative; background:white; }
.side { width:21%; background:#eef1f6; }
.code { flex:1; background:linear-gradient(to top,#f2f4f9 22%,#d3dae5 22% 24%,white 24%); }
.code:after,.side:after { content:''; position:absolute; inset:7px 16% 40%; background:repeating-linear-gradient(#a3b2c9 0 2px,transparent 2px 6px); }
.code:after { background:repeating-linear-gradient(#acb9ca 0 2px,transparent 2px 6px,#88a7ec 6px 8px,transparent 8px 12px); }
.chat { width:27%; }
.chat:after { content:''; position:absolute; inset:5px 3px; border-radius:3px; background:linear-gradient(#dbe6fc 35%,transparent 35% 77%,#dbe6fc 77%); }
.mini-agent .side { width:18%; }
.mini-agent .chat { order:1; width:32%; }
.mini-agent .code { order:2; }
</style>
