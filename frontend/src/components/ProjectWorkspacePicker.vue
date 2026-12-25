<script setup lang="ts">
import { ref } from 'vue'
import { FileInput, Paperclip } from 'lucide-vue-next'
import WorkspaceTransferTree from './WorkspaceTransferTree.vue'
import { workspaceFile } from '@/projectTransfer'
import type { TransferItem } from '@/workspaceTransfer'
import './projectDialogs.css'

const { destination } = defineProps<{ destination?: string }>()
const emit = defineEmits<{ select: [items: TransferItem[]] }>()
const visible = ref(false)
const items = ref<TransferItem[]>([])
const error = ref('')
function open() {
  items.value = []
  error.value = ''
  visible.value = true
}
function confirm() {
  if (!items.value.every(workspaceFile)) {
    error.value = '所选文件已移除或无权读取，请重新选择。'
    return
  }
  emit('select', items.value)
  visible.value = false
}
defineExpose({ open })
</script>

<template>
  <el-dialog v-model="visible" class="project-dialog" align-center append-to-body destroy-on-close width="min(550px,94vw)">
    <template #header="{ titleId }">
      <h2 :id="titleId" class="dialog-title"><component :is="destination ? FileInput : Paperclip" :size="18" />
        {{ destination ? '从工作空间复制' : '引用工作空间文件' }}
      </h2>
    </template>
    <p class="instruction">{{ destination ? '复制到「' + destination + '」，后续修改与原件互不影响。' : '仅当前开发会话可只读引用所选原件，文件不会加入项目或随源码导出。' }}</p>
    <WorkspaceTransferTree v-model:items="items" source :moving="false" @update:items="error = ''" />
    <p v-if="error" role="alert" class="form-error">{{ error }}</p>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :disabled="!items.length" @click="confirm">
        {{ destination ? '复制到项目' : '引用文件' }}{{ items.length ? '（' + items.length + '）' : '' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.instruction { margin:0 0 14px; }
</style>
