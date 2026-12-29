<script setup>
import { ref } from 'vue'
import { CodeXml, PanelsTopLeft, LibraryBig } from 'lucide-vue-next'
import PlatformMark from '@/components/PlatformMark.vue'
import OfflineAssistant from './OfflineAssistant.vue'
import ProjectLayout from '@/views/developmentTwo/ProjectLayout.vue'
const workspace = ref()
const initialLayout = location.hash === '#agent' ? 'agent' : 'editor'
</script>

<template>
<div class="offline-project">
  <header class="shell-header">
    <button class="brand-link" aria-label="项目首页" @click="workspace.pop('home')"><span class="brand-logo"><PlatformMark logo=""/></span></button>
    <nav class="header-tabs">
      <button class="header-tab current-area" @click="workspace.pop('home')"><CodeXml :size="16"/>开发</button>
      <button class="header-tab" @click="workspace.pop('work')"><PanelsTopLeft :size="16"/>工作</button>
      <button class="header-tab" @click="workspace.library()"><LibraryBig :size="16"/>资源</button>
    </nav>
    <div class="header-actions"><span class="preview-flag">原型演示</span><span class="account-avatar">林</span></div>
  </header>
  <ProjectLayout ref="workspace" :assistant-editor="OfflineAssistant" :initial-layout="initialLayout" />
</div>
</template>
