<script setup lang="ts">
import { ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import AssistantIconPicker from '@/components/AssistantIconPicker.vue'
import AssistantIdField from '@/components/AssistantIdField.vue'
import { defaultAssistantIcon } from '@/assistantIcons'
import { makeId, usePlatformStore } from '@/stores/platform'

const props = defineProps<{ scope: 'personal' | 'organization' }>()
const emit = defineEmits<{ created: [id: string] }>()
const open = defineModel<boolean>({ required: true })
const platform = usePlatformStore()
const name = ref('')
const description = ref('')
const assistantId = ref('')
const icon = ref(defaultAssistantIcon)

watch(open, value => {
  if (!value) return
  name.value = ''
  description.value = ''
  assistantId.value = makeId('assistant')
  icon.value = defaultAssistantIcon
})
watch(() => platform.currentUser.id, () => { open.value = false })

function submit() {
  if (!open.value || !name.value.trim()) return
  const draft = { name: name.value, description: description.value, icon: icon.value, instructions: '', resourceIds: [], allowedUserIds: [] }
  const assistant = props.scope === 'organization'
    ? platform.createOrganizationAssistant(draft, assistantId.value)
    : platform.createPersonalAssistant(draft, assistantId.value)
  if (!assistant) {
    ElMessage.error('创建助理失败，请重试')
    return
  }
  open.value = false
  ElMessage.success(props.scope === 'organization' ? '已创建组织助理' : '已创建个人助理')
  emit('created', assistant.id)
}
</script>

<template>
  <el-dialog v-model="open" title="新建助理" width="min(540px, calc(100vw - 28px))" align-center destroy-on-close :close-on-click-modal="false">
    <el-form id="new-assistant-form" class="assistant-create-form" label-position="top" @submit.prevent="submit">
      <div class="assistant-create-identity">
        <el-form-item label="图标"><AssistantIconPicker v-model="icon" /></el-form-item>
        <el-form-item label="名称" required>
          <el-input v-model="name" aria-label="助理名称" maxlength="60" placeholder="例如：项目周报助理" />
        </el-form-item>
      </div>
      <el-form-item label="描述">
        <el-input v-model="description" aria-label="描述" type="textarea" :rows="3" placeholder="例如：整理项目进展，生成每周汇报初稿" />
      </el-form-item>
      <el-form-item label="助理 ID">
        <AssistantIdField :id="assistantId" />
        <span class="assistant-id-description">系统分配，创建后沿用此 ID。</span>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="open = false">取消</el-button>
      <el-button type="primary" native-type="submit" form="new-assistant-form" :disabled="!name.trim()">创建并配置</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.assistant-create-form { display: grid; gap: 14px; }
.assistant-create-form :deep(.el-form-item) { margin-bottom: 0; }
.assistant-create-identity { display: grid; grid-template-columns: 52px minmax(0, 1fr); gap: 14px; align-items: end; }
.assistant-create-identity .el-input { width: 100%; }
.assistant-id-description { color: var(--muted); font-size: 12px; line-height: 1.5; margin-top: 5px; }
</style>
