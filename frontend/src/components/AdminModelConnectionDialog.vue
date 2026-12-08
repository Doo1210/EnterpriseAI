<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useOrganizationAdminStore, type AdminConnection } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import ModelProviderFields from './ModelProviderFields.vue'
import { modelConnectionIssue, type ModelProtocol, type ModelProviderSelection } from '@/modelConfiguration'

const props = defineProps<{ connectionId?: string }>()
const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ saved: [id: string] }>()
const admin = useOrganizationAdminStore()
const platform = usePlatformStore()
const connections = computed(() => admin.connections.filter(connection => connection.type === '模型'))
const activeMembers = computed(() => platform.users.filter(item => item.status !== 'disabled'))
const selectedId = ref('')
const selected = computed(() => connections.value.find(connection => connection.id === selectedId.value))
const fresh = (connection?: AdminConnection) => ({
  name: connection?.name ?? '', endpoint: connection?.endpoint ?? '',
  modelProvider: (connection ? connection.modelProvider ?? 'openai-compatible' : '') as ModelProviderSelection,
  modelProtocol: connection?.modelProtocol ?? 'openai-chat' as ModelProtocol,
  credentialMode: connection ? connection.credentialMode ?? 'environment' : 'organization' as const,
  credentialValue: '', credentialMemberId: '',
})
const draft = ref(fresh())
const savedDraft = ref('')
const error = ref('')
const testResult = ref<{ configuration: string; type: 'success' | 'error'; text: string }>()
const configuration = computed(() => JSON.stringify([draft.value.endpoint.trim(), draft.value.modelProvider, draft.value.modelProtocol,
  draft.value.credentialMode, draft.value.credentialValue.trim(), draft.value.credentialMemberId, selected.value?.credentialRef, selected.value?.status]))
const currentTest = computed(() => testResult.value?.configuration === configuration.value ? testResult.value : undefined)
const dirty = computed(() => open.value && JSON.stringify(draft.value) !== savedDraft.value)
const { beforeClose, confirmDiscard } = useUnsavedChanges(dirty)

function loadConnection(id: string) {
  const connection = connections.value.find(item => item.id === id)
  selectedId.value = connection?.id ?? ''
  draft.value = fresh(connection)
  savedDraft.value = JSON.stringify(draft.value)
  error.value = ''
  testResult.value = undefined
}

watch(open, visible => {
  if (visible) loadConnection(props.connectionId ?? '')
  else draft.value.credentialValue = ''
}, { immediate: true })

async function chooseConnection(value: string) {
  if (value !== selectedId.value && await confirmDiscard()) loadConnection(value)
}

async function cancel() {
  if (await confirmDiscard()) open.value = false
}

function test() {
  const fields = draft.value
  const hasCredential = fields.credentialMode !== 'organization' || !!(fields.credentialValue.trim()
    || (selected.value?.credentialMode === 'organization' && selected.value.credentialRef))
  const issue = selected.value?.status === '已停用' ? '请先启用连接。'
    : !fields.modelProvider ? '请选择提供商。' : modelConnectionIssue(fields.endpoint, fields.modelProtocol, hasCredential)
  error.value = ''
  testResult.value = { configuration: configuration.value, type: issue ? 'error' : 'success',
    text: issue || '模拟检查通过，已核对连接参数。可保存后继续测试指定模型。' }
}

function save() {
  const modelProvider = draft.value.modelProvider
  if (!modelProvider) { error.value = '请选择提供商。'; return }
  const tested = currentTest.value?.type === 'success'
  const fields = { ...draft.value, modelProvider, name: draft.value.name.trim(), type: '模型' as const }
  if (!admin.saveConnection(fields, selectedId.value || undefined)) {
    error.value = '保存失败，请检查名称、HTTP 或 HTTPS 地址及凭据设置。'
    return
  }
  const connection = selected.value ?? connections.value.find(item => item.name === fields.name)
  if (!connection) return
  if (tested) {
    admin.testConnection(connection.id)
  }
  ElMessage.success(connection.status === '待检测' ? '已保存模型连接，待检测' : '已保存模型连接')
  loadConnection(connection.id)
  emit('saved', connection.id)
  open.value = false
}

async function toggle() {
  const connection = selected.value
  if (!connection) return
  const enabled = connection.status === '已停用'
  if (!enabled) {
    const count = admin.affectedByConnection(connection.id).length
    try {
      await ElMessageBox.confirm(`停用后会影响 ${count} 项依赖能力。`, '停用模型连接', { type: 'warning' })
    } catch { return }
  }
  if (admin.setConnectionEnabled(connection.id, enabled)) ElMessage.success(enabled ? '已启用，可重新检测' : '已停用模型连接')
}
</script>

<template>
  <el-dialog v-model="open" title="模型连接" class="model-connection-dialog" width="min(640px, calc(100vw - 24px))"
    :before-close="beforeClose" align-center append-to-body destroy-on-close>
    <el-form label-position="top" @submit.prevent="save">
      <ModelProviderFields :key="selectedId" v-model:provider="draft.modelProvider" v-model:protocol="draft.modelProtocol" v-model:endpoint="draft.endpoint">
        <template #before-fields>
          <el-form-item v-if="connections.length" label="选择连接">
            <el-select :model-value="selectedId" aria-label="选择模型连接" @change="chooseConnection">
              <el-option label="新建模型连接" value="" />
              <el-option v-for="connection in connections" :key="connection.id" :label="connection.name + ' · ' + connection.status" :value="connection.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="连接名称" required><el-input v-model="draft.name" aria-label="连接名称" maxlength="60" /></el-form-item>
        </template>
      </ModelProviderFields>
      <el-form-item label="凭据方式">
        <el-select v-model="draft.credentialMode" aria-label="模型连接凭据方式" @change="draft.credentialValue = ''">
          <el-option label="环境变量回退" value="environment" /><el-option label="组织共享凭据" value="organization" />
          <el-option label="成员本人凭据" value="member" /><el-option label="无需凭据" value="none" />
        </el-select>
      </el-form-item>
      <el-form-item v-if="draft.credentialMode === 'member'" label="绑定成员">
        <el-select v-model="draft.credentialMemberId" filterable aria-label="绑定成员">
          <el-option v-for="member in activeMembers" :key="member.id" :label="member.name" :value="member.id" />
        </el-select>
      </el-form-item>
      <el-form-item v-if="draft.credentialMode === 'organization' || draft.credentialMode === 'member'" label="API Key">
        <el-input v-model="draft.credentialValue" aria-label="API Key" type="password" show-password autocomplete="new-password"
          :placeholder="selected?.credentialRef || selected?.memberCredentialRefs?.[draft.credentialMemberId] ? '已配置，留空保留当前凭据' : '输入演示凭据'" />
      </el-form-item>
      <p v-if="error" class="model-connection-error" role="alert">{{ error }}</p>
      <p v-else-if="selected?.lastError" class="muted">{{ selected.lastError }}</p>
      <el-alert v-if="currentTest" :type="currentTest.type" :title="currentTest.text" :closable="false" show-icon />
    </el-form>
    <template #footer>
      <el-button v-if="selected" @click="toggle">{{ selected.status === '已停用' ? '启用连接' : '停用连接' }}</el-button>
      <el-button @click="cancel">取消</el-button>
      <el-button :disabled="selected?.status === '已停用'" @click="test">测试连接</el-button>
      <el-button type="primary" @click="save">保存连接</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.model-connection-error { color: var(--el-color-danger); }
:global(.model-connection-dialog > .el-dialog__body) { max-height: min(65dvh, calc(100dvh - 165px)); overflow-y: auto; overscroll-behavior: contain; }
:global(.model-connection-dialog > .el-dialog__footer) { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
:global(.model-connection-dialog > .el-dialog__footer .el-button) { margin: 0; }
</style>
