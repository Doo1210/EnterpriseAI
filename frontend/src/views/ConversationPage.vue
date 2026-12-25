<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'
import { useRoute } from 'vue-router'
import { useDevelopmentPlugins } from '@/useDevelopmentPlugins'
import ConversationView from './ConversationView.vue'

const ProjectDebugView = defineAsyncComponent(() => import('./ProjectDebugView.vue'))
const route = useRoute()
const plugins = useDevelopmentPlugins()
// 首次发送前按本轮调试的草稿定位，发送后从会话列表返回也能恢复扩展。
const session = computed(() => {
  const { id } = route.params
  const { debugSession } = route.query
  if (!id && !debugSession) return
  return plugins.value.find(p => p.debugType === 'session'
    && (id ? p.runtime.chatId === id : p.runtime.draftId === debugSession))
})
</script>

<template>
  <ProjectDebugView v-if="session" :key="session.runtime.draftId" :session-project="session">
    <ConversationView :debug-project="session" />
  </ProjectDebugView>
  <ConversationView v-else />
</template>
