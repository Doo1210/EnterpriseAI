<script setup lang="ts">
import { ref } from 'vue'
import { X } from 'lucide-vue-next'
import WorkspaceDialog from './WorkspaceDialog.vue'
import WorkspaceTransferTree from './WorkspaceTransferTree.vue'
import { copyWorkspaceFile } from '@/projectTransfer'
import { transferKey, type TransferItem } from '@/workspaceTransfer'

const emit = defineEmits<{ close: []; select: [files: File[]] }>()
const items = ref<TransferItem[]>([])
const error = ref('')

function confirm() {
  if (!items.value.length) return
  let files: File[]
  try {
    files = items.value.map(copyWorkspaceFile)
  } catch (e) {
    error.value = e instanceof Error && !(e instanceof DOMException) ? e.message : '文件读取失败，请重新选择。'
    return
  }
  emit('select', files)
  emit('close')
}
</script>

<template>
  <WorkspaceDialog :model-value="true" title="工作空间文件" context="可多选。所选文件仅作为本轮附件发送，不会保存到工作目录。"
    :width="532" @update:model-value="emit('close')">
    <WorkspaceTransferTree v-model:items="items" source :moving="false" @update:items="error = ''" />
    <div class="selection">
      <span aria-live="polite">已选 {{ items.length }} 个文件</span>
      <button v-for="item in items" :key="transferKey(item)" type="button" :aria-label="'取消选择 ' + item.name"
        @click="items = items.filter(entry => entry !== item); error = ''">{{ item.name }} <X :size="13" /></button>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <template #footer>
      <el-button @click="emit('close')">取消</el-button>
      <el-button type="primary" :disabled="!items.length" @click="confirm">添加附件</el-button>
    </template>
  </WorkspaceDialog>
</template>

<style scoped>
.selection { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; margin-top: 12px; font-size: 13px; max-height: 86px; overflow: auto; }
.selection button { display: flex; align-items: center; gap: 5px; background: var(--surface-muted); color: var(--text); border-radius: 6px; padding: 4px 7px; border: 1px solid var(--line); font: inherit; overflow-wrap: anywhere; max-width: 100%; }
.selection button svg { flex: none; }
.error { color: var(--el-color-danger-dark-2); margin: 10px 0 0; }
</style>
