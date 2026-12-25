<script lang="ts">
import { ElMessage } from 'element-plus'

const messageTimeFormat = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

function messageTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : messageTimeFormat.format(date)
}

async function copyMessage(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    ElMessage.success('已复制')
  } catch {
    ElMessage.error('复制失败，请重试')
  }
}
</script>

<script setup lang="ts">
import { Copy, Paperclip } from 'lucide-vue-next'
import { downloadAttachment, type ConversationAttachment } from '@/conversationAttachments'
import ConversationMarkdown from './ConversationMarkdown.vue'

defineProps<{ user?: boolean; text: string; model?: string; createdAt?: string; attachments?: ConversationAttachment[] }>()
const emit = defineEmits<{ link: [event: MouseEvent] }>()
</script>

<template>
  <article class="message" :class="user ? 'is-user' : 'is-assistant'">
    <div class="message-body">
      <slot name="references" />
      <div v-if="attachments?.length" class="message-references" aria-label="本轮附件">
        <button v-for="(item, index) in attachments" :key="index" type="button"
          :title="'下载 ' + item.name" @click="downloadAttachment(item)"><Paperclip :size="14" aria-hidden="true" />{{ item.name }}</button>
      </div>
      <p v-if="user && text" class="message-text">{{ text }}</p>
      <ConversationMarkdown v-else-if="!user" class="assistant-response" copy-code :text="text" @copy="copyMessage" @click="emit('link', $event)" />
      <slot />
    </div>
    <div class="message-actions">
      <button v-if="text" type="button" :aria-label="user ? '复制消息' : '复制回复'" title="复制" @click="copyMessage(text)">
        <Copy :size="15" aria-hidden="true" />
      </button>
      <span v-if="model" class="message-model" :title="model">{{ model }}</span>
      <slot name="usage" />
      <time v-if="createdAt" :datetime="createdAt">{{ messageTime(createdAt) }}</time>
    </div>
  </article>
</template>

<style scoped>
@import '../conversationSurface.css';

.message-actions { max-width: 100%; flex-wrap: wrap; }
.message-actions button { display: grid; place-items: center; width: 28px; height: 28px; border: 0; border-radius: 6px; background: transparent; color: inherit; }
.message-actions button:hover { background: var(--surface-hover); color: var(--text); }
@media (hover: hover) {
  .message:not(:last-child) .message-actions { opacity: 0; }
  .message:is(:hover, :focus-within) .message-actions { opacity: 1; }
}
</style>
