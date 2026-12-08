<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElCheckboxGroup, ElMessage } from 'element-plus'
import AssetDialog from './AssetDialog.vue'
import ModelConnectionTest from './ModelConnectionTest.vue'
import ModelIdentityFields from './ModelIdentityFields.vue'
import ModelProviderFields from './ModelProviderFields.vue'
import {
  defaultModelCapabilities, modelCapabilities, modelCapabilityLabels, modelCategoryOf,
  modelDraftTestMessage,
} from '@/modelConfiguration'
import { capabilityConnectionId } from '@/stores/organizationAdminData'
import { usePlatformStore, type Resource } from '@/stores/platform'
import { useResourceManagementStore, type PublicModelAccessFields } from '@/stores/resourceManagement'
import { useUnsavedChanges } from '@/useUnsavedChanges'

const props = defineProps<{ modelId?: string; connectionId?: string }>()
const emit = defineEmits<{ saved: [model: Resource, created: boolean] }>()
const open = defineModel<boolean>({ required: true })
const platform = usePlatformStore()
const management = useResourceManagementStore()
const model = computed(() => management.models.find(item => item.id === props.modelId && item.scope === 'organization'))
const connection = computed(() => platform.organizationConnections.find(item => item.type === '模型'
  && item.id === (model.value ? capabilityConnectionId(model.value) : props.connectionId)))
const initialFields = (): PublicModelAccessFields => ({
  name: model.value?.name ?? '', description: model.value?.description ?? '',
  modelIdentifier: model.value?.modelIdentifier ?? '',
  modelCapabilities: model.value ? [...(model.value.modelCapabilities ?? defaultModelCapabilities(modelCategoryOf(model.value)))] : [],
  connectionId: (model.value ? capabilityConnectionId(model.value) : connection.value?.id) ?? '',
  modelProvider: connection.value ? connection.value.modelProvider ?? 'openai-compatible' : '',
  modelProtocol: connection.value?.modelProtocol ?? 'openai-chat', endpoint: connection.value?.endpoint ?? '', credentialValue: '',
})
const form = ref(initialFields())
const testResult = ref<{ configuration: string; type: 'success' | 'error'; text: string }>()
const configuration = computed(() => JSON.stringify([form.value.modelIdentifier.trim(),
  [...(form.value.modelCapabilities ?? [])].sort(), form.value.modelProvider, form.value.modelProtocol, form.value.endpoint.trim(),
  form.value.credentialValue.trim(), connection.value?.status, connection.value?.credentialMode, connection.value?.credentialRef,
  connection.value?.memberCredentialRefs?.[platform.currentUser.id], connection.value?.endpoint]))
const currentTest = computed(() => testResult.value?.configuration === configuration.value ? testResult.value : undefined)
const snapshot = ref('')
const dirty = computed(() => open.value && JSON.stringify(form.value) !== snapshot.value)
const { beforeClose, confirmDiscard } = useUnsavedChanges(dirty)
const hasSavedCredential = computed(() => connection.value?.credentialRef || connection.value?.credentialMode === 'environment'
  || connection.value?.memberCredentialRefs?.[platform.currentUser.id])

watch([open, () => props.modelId, () => props.connectionId], ([active]) => {
  testResult.value = undefined
  form.value = initialFields()
  snapshot.value = JSON.stringify(form.value)
  if (active && props.modelId && !model.value) open.value = false
}, { immediate: true })
watch(() => platform.currentUser.id, () => { open.value = false })

async function cancel() {
  if (await confirmDiscard()) open.value = false
}

function test() {
  const issue = management.publicModelAccessIssue(form.value, props.modelId, true)
  testResult.value = { configuration: configuration.value, type: issue ? 'error' : 'success',
    text: issue || modelDraftTestMessage(form.value.modelIdentifier, form.value.modelCapabilities ?? []) }
}

function save() {
  const fields = { ...form.value, name: form.value.name.trim() || form.value.modelIdentifier.trim(), tested: currentTest.value?.type === 'success' }
  const issue = management.publicModelAccessIssue(fields, props.modelId, fields.tested)
  if (issue) return void ElMessage.error(issue)
  const item = management.savePublicModelAccess(fields, props.modelId)
  if (!item) {
    ElMessage.error('无法保存模型，请检查显示名称是否重复及接入配置。')
    return
  }
  form.value.credentialValue = ''
  open.value = false
  emit('saved', item, !props.modelId)
}
</script>

<template>
  <AssetDialog v-model="open" type="模型" :title="model ? '编辑模型' : '接入模型'" :before-close="beforeClose">
    <el-form label-position="top" @submit.prevent="save">
      <section class="model-access-fields" aria-label="连接配置">
        <ModelProviderFields v-if="open" :key="modelId ?? connectionId" v-model:provider="form.modelProvider"
          v-model:protocol="form.modelProtocol" v-model:endpoint="form.endpoint">
          <template #before-fields><h3>连接配置</h3></template>
        </ModelProviderFields>
        <el-form-item label="API Key">
          <el-input v-model="form.credentialValue" aria-label="API Key" type="password" show-password autocomplete="new-password"
            :placeholder="hasSavedCredential ? '已配置，留空保留当前凭据' : '输入演示凭据'" />
        </el-form-item>
      </section>
      <section class="asset-dialog-section" aria-label="模型信息">
        <h3>模型信息</h3>
        <ModelIdentityFields v-model:name="form.name" v-model:identifier="form.modelIdentifier" />
        <el-form-item label="能力" required>
          <el-checkbox-group v-model="form.modelCapabilities" aria-label="能力">
            <el-checkbox v-for="capability in modelCapabilities" :key="capability" :value="capability">{{ modelCapabilityLabels[capability] }}</el-checkbox>
          </el-checkbox-group>
        </el-form-item>
        <ModelConnectionTest :result="currentTest" @test="test" />
      </section>
    </el-form>
    <template #footer>
      <el-button @click="cancel">取消</el-button>
      <el-button type="primary" @click="save">{{ modelId ? '保存' : '保存并授权' }}</el-button>
    </template>
  </AssetDialog>
</template>

<style scoped>
.model-access-fields h3 { margin: 0 0 12px; font-size: 14px; font-weight: 650; }
</style>
