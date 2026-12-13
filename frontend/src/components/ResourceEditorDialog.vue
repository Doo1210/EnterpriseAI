<script setup lang="ts">
import AdminAssetBindings from './AdminAssetBindings.vue'
import { initialValues } from '@/assetSlots'
import type { SlotValues } from '@/businessAssetPackage'
import { computed, ref, watch } from 'vue'
import { ElCheckboxGroup, ElMessage, ElMessageBox } from 'element-plus'
import AssetDialog from './AssetDialog.vue'
import ModelConnectionTest from './ModelConnectionTest.vue'
import ModelIdentityFields from './ModelIdentityFields.vue'
import ModelProviderFields from './ModelProviderFields.vue'
import {
  defaultModelCapabilities, isConversationModel, modelCapabilities as modelCapabilityOptions, modelCapabilityLabels,
  modelCapabilitiesRequiredMessage, modelCategoryOf, modelConnectionIssue, modelDraftTestMessage, modelIdentifierIssue, validModelCapabilities,
  type ModelCapability, type ModelProtocol, type ModelProviderSelection,
} from '@/modelConfiguration'
import { resourceUnavailableReason } from '@/resourceAvailability'
import { validResourceEndpoint } from '@/resourceGovernance'
import { usePlatformStore, type Resource } from '@/stores/platform'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import { readConfigurationDraft, saveConfigurationDraft } from '@/resourceConfigurationDraft'

const props = defineProps<{ type: Resource['type']; resourceId?: string; inline?: boolean }>()
const emit = defineEmits<{ saved: [resource: Resource, created: boolean] }>()
const open = defineModel<boolean>({ required: true })
const platform = usePlatformStore()
const statuses: Resource['status'][] = ['可用', '未连接', '停用']
const resourceType = computed(() => props.type)
const resourceId = ref<string>()
const name = ref('')
const description = ref('')
const skillInstructions = ref('')
const skillSlug = ref('')
const endpoint = ref('')
const modelCredential = ref('')
const modelIdentifier = ref('')
const modelProvider = ref<ModelProviderSelection>('')
const modelProtocol = ref<ModelProtocol>('openai-chat')
const modelCapabilities = ref<ModelCapability[]>([])
const resourceStatus = ref<Resource['status']>('可用')
const recipientIds = ref<string[]>([])
const testResult = ref<{ type: 'success' | 'error'; text: string; configuration: string }>()
const recipients = computed(() => platform.users.filter(user => user.id !== platform.currentUser.id && user.status !== 'disabled'))
const selectedResource = computed(() => platform.resources.find(item => item.id === resourceId.value
  && item.type === props.type && (props.inline && item.type === '技能'
    ? platform.canEditResourceConfiguration(item.id) : platform.resourceAccess(item.id).canEdit)
  && (item.type !== '技能' || (item.scope === 'organization') === !!props.inline)))
const model = computed(() => props.type === '模型' ? selectedResource.value : undefined)
const quota = computed(() => model.value && isConversationModel(model.value) ? platform.modelQuota(model.value.id) : undefined)
const isDefault = computed(() => !!quota.value && platform.currentUser.defaultModelId === model.value?.id)
const modelFacts = computed(() => props.type === '模型' ? [
  ...(model.value ? [{ label: '状态', value: model.value.status }] : []),
  ...(quota.value ? [{ label: '本人额度', value: quota.value.summary }] : []),
  ...(isDefault.value ? [{ label: '默认模型', value: '本人默认' }] : []),
] : undefined)
const title = computed(() => model.value?.name ?? (props.type === '模型' ? '接入模型' : formatTypeLabel(resourceId.value || props.type === '技能' ? '编辑' : '添加', props.type)))
const inputNameLabel = computed(() => formatTypeLabel('', props.type, '名称'))
const saveLabel = computed(() => formatTypeLabel('保存', props.type))
const reason = computed(() => resourceUnavailableReason(selectedResource.value))
const modelConfiguration = computed(() => JSON.stringify([modelProvider.value, modelProtocol.value, endpoint.value.trim(),
  modelIdentifier.value.trim(), [...modelCapabilities.value].sort(), modelCredential.value.trim(), model.value?.personalCredentialRef,
  model.value?.statusBeforeSuspension]))
const currentTestResult = computed(() => testResult.value?.configuration === modelConfiguration.value ? testResult.value : undefined)
const displayName = computed(() => name.value.trim() || (props.type === '模型' ? modelIdentifier.value.trim() : ''))
const slotValues = ref<SlotValues>({})
const formState = () => JSON.stringify([slotValues.value, name.value, description.value, skillSlug.value, skillInstructions.value,
  modelConfiguration.value, resourceStatus.value, recipientIds.value])
const snapshot = ref('')
const savedRevision = ref('')
const draftStored = ref(false)
const skillDraftKey = computed(() => open.value && selectedResource.value?.type === '技能'
  ? `ai-worker-draft:skill:${platform.currentUser.id}:${selectedResource.value.id}` : undefined)
const skillFields = () => ({ name: name.value, description: description.value, instructions: skillInstructions.value, slug: skillSlug.value, bindings: slotValues.value })
const configurationConflict = computed(() => !!skillDraftKey.value && !!selectedResource.value
  && savedRevision.value !== platform.skillConfigurationRevision(selectedResource.value))
const dirty = computed(() => open.value && formState() !== snapshot.value)
const recoverableInstructions = ref('')
const instructionsAtRisk = computed(() => !!skillDraftKey.value && dirty.value && !draftStored.value
  && skillInstructions.value.trim() !== recoverableInstructions.value)
const { beforeClose, confirmDiscard } = useUnsavedChanges(instructionsAtRisk, ['type', 'tab'])

watch([open, () => props.resourceId, resourceType], ([active, id]) => {
  modelCredential.value = ''
  testResult.value = undefined
  if (!active) return
  resourceId.value = id
  const item = selectedResource.value
  if ((id || props.type === '技能') && !item) {
    open.value = false
    return
  }
  loadFields(item)
  endpoint.value = item?.personalEndpoint ?? ''
  modelIdentifier.value = item?.modelIdentifier ?? ''
  modelProvider.value = item ? item.modelProvider ?? 'openai-compatible' : ''
  modelProtocol.value = item?.modelProtocol ?? 'openai-chat'
  modelCapabilities.value = item?.type === '模型' ? [...(item.modelCapabilities ?? defaultModelCapabilities(modelCategoryOf(item)))] : []
  resourceStatus.value = item?.status ?? '可用'
  recipientIds.value = item?.allowedUserIds.filter(memberId => recipients.value.some(user => user.id === memberId)) ?? []
  snapshot.value = formState()
  savedRevision.value = item?.type === '技能' ? platform.skillConfigurationRevision(item) : ''
  const stored = skillDraftKey.value ? readConfigurationDraft<ReturnType<typeof skillFields>>(skillDraftKey.value) : undefined
  draftStored.value = !!stored
  if (stored) {
    name.value = stored.fields.name
    description.value = stored.fields.description
    skillInstructions.value = stored.fields.instructions
    skillSlug.value = stored.fields.slug
    slotValues.value = stored.fields.bindings ?? slotValues.value
    savedRevision.value = stored.revision
  }
  recoverableInstructions.value = skillInstructions.value.trim()
}, { immediate: true })
watch(() => platform.currentUser.id, () => { open.value = false })
watch(() => selectedResource.value?.id, (current, previous) => {
  if (previous && !current && resourceId.value === previous) open.value = false
})
watch(formState, () => {
  const key = skillDraftKey.value
  if (dirty.value) {
    if (key) storeSkillDraft(key)
  } else if (key && draftStored.value && !configurationConflict.value) {
    saveConfigurationDraft(key)
    draftStored.value = false
    recoverableInstructions.value = skillInstructions.value.trim()
  }
})

function storeSkillDraft(key: string) {
  draftStored.value = saveConfigurationDraft(key, { revision: savedRevision.value, fields: skillFields() })
  if (draftStored.value) recoverableInstructions.value = skillInstructions.value.trim()
}

function loadFields(item?: Resource) {
  slotValues.value = initialValues(item?.deployment?.slots, item?.dependencyIds)
  name.value = item?.name ?? ''
  description.value = item?.description ?? ''
  skillInstructions.value = item?.skillInstructions ?? ''
  recoverableInstructions.value = skillInstructions.value.trim()
  skillSlug.value = item?.skillSlug ?? ''
}

async function reloadSkill() {
  const item = selectedResource.value
  if (!item || !skillDraftKey.value) return
  try {
    await ElMessageBox.confirm('读取最新配置会清除当前草稿。', '重新读取技能', {
      type: 'warning', confirmButtonText: '清除草稿并读取', cancelButtonText: '保留草稿',
    })
  } catch { return }
  if (selectedResource.value?.id !== item.id || !skillDraftKey.value) return
  saveConfigurationDraft(skillDraftKey.value)
  loadFields(item)
  snapshot.value = formState()
  savedRevision.value = platform.skillConfigurationRevision(item)
}

const reviewingLatest = ref(false)
function keepDraftOnLatest() {
  if (!selectedResource.value || !skillDraftKey.value) return
  savedRevision.value = platform.skillConfigurationRevision(selectedResource.value)
  storeSkillDraft(skillDraftKey.value)
  reviewingLatest.value = false
}

function formatTypeLabel(prefix: string, type: Resource['type'], suffix = '') {
  return `${prefix}${type}${suffix}`
}

async function cancel() {
  // Inline editors navigate on close. The route guard handles that exit once.
  if (props.inline || await confirmDiscard()) open.value = false
}

function persist(tested: boolean) {
  const provider = modelProvider.value
  if (props.type === '模型') {
    const issue = !provider ? '请选择提供商。'
      : modelIdentifierIssue(modelIdentifier.value) || (validModelCapabilities(modelCapabilities.value) ? '' : modelCapabilitiesRequiredMessage)
    if (issue) return void ElMessage.error(issue)
  }
  if (!displayName.value || configurationConflict.value) return
  if (props.type === '技能' && skillSlug.value.trim() && !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(skillSlug.value.trim().replace(/^\//, ''))) {
    ElMessage.error('技能标识以小写字母或数字开头，支持小写字母、数字、短横线和下划线，最多 64 位。')
    return
  }
  if (props.type === '模型' && (!resourceId.value || endpoint.value) && !validResourceEndpoint(endpoint.value.trim())) {
    ElMessage.error('请输入完整的 HTTP 或 HTTPS API 地址。')
    return
  }
  const created = !resourceId.value
  const item = platform.savePersonalResource({
    name: displayName.value,
    description: description.value,
    skillInstructions: skillInstructions.value,
    skillSlug: skillSlug.value,
    assetBindings: props.inline ? slotValues.value : undefined,
    personalEndpoint: endpoint.value,
    credentialValue: modelCredential.value,
    modelIdentifier: modelIdentifier.value,
    modelProtocol: modelProtocol.value,
    ...(props.type === '模型' && provider ? { modelProvider: provider, modelCapabilities: modelCapabilities.value } : {}),
    type: props.type,
    status: props.type === '模型' ? selectedResource.value?.status ?? '未连接' : resourceStatus.value,
    allowedUserIds: recipientIds.value,
  }, resourceId.value, skillDraftKey.value ? savedRevision.value : undefined)
  if (!item) {
    ElMessage.error(`无法保存${props.type}，请检查最新归属权限${props.type === '技能' ? '及同一归属下技能标识是否重复' : '和配置条件'}。`)
    return
  }
  if (item.type === '模型' && tested) platform.testPersonalModel(item.id)
  if (skillDraftKey.value) saveConfigurationDraft(skillDraftKey.value)
  if (item.type === '技能') {
    loadFields(item)
    savedRevision.value = platform.skillConfigurationRevision(item)
    draftStored.value = false
  }
  resourceId.value = item.id
  modelCredential.value = ''
  snapshot.value = formState()
  emit('saved', item, created)
  return item
}

function save() {
  const creating = !resourceId.value
  const tested = currentTestResult.value?.type === 'success'
  const item = persist(tested)
  if (!item) return
  if (!props.inline) open.value = false
  ElMessage.success(item.type === '模型' && item.status === '未连接' ? '模型配置已保存，待检测'
    : creating ? `已添加${props.type}` : `${props.type}已更新`)
}

function testConnection() {
  const issue = model.value?.statusBeforeSuspension !== undefined ? '模型已被管理员停用。'
    : !modelProvider.value ? '请选择提供商。'
    : modelIdentifierIssue(modelIdentifier.value) || (!validModelCapabilities(modelCapabilities.value) ? modelCapabilitiesRequiredMessage
      : modelConnectionIssue(endpoint.value, modelProtocol.value, !!(modelCredential.value.trim() || model.value?.personalCredentialRef)))
  testResult.value = { type: issue ? 'error' : 'success', configuration: modelConfiguration.value,
    text: issue || modelDraftTestMessage(modelIdentifier.value, modelCapabilities.value) }
}

function setDefaultModel() {
  if (model.value && platform.setDefaultModel(model.value.id)) ElMessage.success('已设为本人的默认模型')
  else ElMessage.warning('模型当前不可用，请检查授权或额度。')
}
</script>

<template>
  <AssetDialog v-model="open" :type="resourceType" :title="title" :inline="inline" :before-close="beforeClose" :context="model ? '个人模型' : undefined">
    <p v-if="resourceType !== '模型' && selectedResource && reason" class="resource-unavailable">{{ reason }}</p>
    <p v-if="resourceType === '技能' && dirty" class="muted" role="status">{{ draftStored ? '个人草稿' : '草稿仅保留在当前页面' }} · 保存后生效</p>
    <div v-if="configurationConflict" class="resource-unavailable" role="status">
      <p>技能配置已更新，当前草稿仍保留。</p>
      <el-button size="small" @click="reviewingLatest = true">核对最新配置</el-button>
      <el-button size="small" @click="reloadSkill">重新读取配置</el-button>
    </div>
    <el-form label-position="top" @submit.prevent="save">
      <AdminAssetBindings v-if="inline && selectedResource?.deployment?.slots?.length" v-model="slotValues" :slots="selectedResource.deployment.slots" />
      <el-form-item v-if="resourceType !== '模型'" :label="inputNameLabel" required><el-input v-model="name" :maxlength="resourceType === '技能' ? undefined : 60" :aria-label="inputNameLabel" :placeholder="formatTypeLabel('输入', resourceType, '名称')" /></el-form-item>
      <div v-if="!['技能', '知识', '模型'].includes(resourceType)">
        <el-form-item label="状态"><el-select v-model="resourceStatus" aria-label="状态" :disabled="selectedResource?.statusBeforeSuspension !== undefined"><el-option v-for="status in statuses" :key="status" :value="status" :label="status" /></el-select></el-form-item>
      </div>
      <el-form-item v-if="resourceType !== '模型'" label="用途说明"><el-input v-model="description" type="textarea" :rows="4" :maxlength="resourceType === '技能' ? 1024 : 400" :placeholder="formatTypeLabel('说明该', resourceType, '的适用场景')" /></el-form-item>
      <el-form-item v-if="resourceType === '技能'" label="技能标识">
        <el-input v-model="skillSlug" maxlength="65" aria-label="技能标识" placeholder="例如 meeting-summary；留空自动生成" />
        <p class="resource-sharing-hint muted">同一归属内唯一。支持小写字母、数字、短横线和下划线。</p>
      </el-form-item>
      <template v-if="resourceType === '模型'">
        <section class="model-connection-fields" aria-label="连接配置">
          <ModelProviderFields v-if="open" :key="resourceId" v-model:provider="modelProvider" v-model:protocol="modelProtocol" v-model:endpoint="endpoint">
            <template #before-fields><h3>连接配置</h3></template>
          </ModelProviderFields>
          <el-form-item label="API Key">
            <el-input v-model="modelCredential" aria-label="API Key" type="password" show-password autocomplete="new-password"
              :placeholder="model?.personalCredentialRef ? '已配置，留空保留当前凭据' : '输入演示凭据'" />
          </el-form-item>
        </section>
        <section class="asset-dialog-section" aria-label="模型信息">
          <h3>模型信息</h3>
          <ModelIdentityFields v-model:name="name" v-model:identifier="modelIdentifier" />
          <p v-if="model && reason" class="resource-unavailable">{{ reason }}</p>
          <dl v-if="model && modelFacts?.length" class="asset-dialog-facts">
            <div v-for="fact in modelFacts" :key="fact.label"><dt>{{ fact.label }}</dt><dd>{{ fact.value }}</dd></div>
          </dl>
          <el-form-item label="能力" required>
            <el-checkbox-group v-model="modelCapabilities" aria-label="能力">
              <el-checkbox v-for="capability in modelCapabilityOptions" :key="capability" :value="capability">
                {{ modelCapabilityLabels[capability] }}
              </el-checkbox>
            </el-checkbox-group>
          </el-form-item>
          <ModelConnectionTest :result="currentTestResult" @test="testConnection" />
        </section>
      </template>
      <el-form-item v-if="resourceType === '技能'" label="技能指令">
        <el-input v-model="skillInstructions" aria-label="技能指令" type="textarea" :rows="8" placeholder="填写执行步骤、输入要求和输出格式" />
      </el-form-item>
      <section v-if="resourceType === '技能' && selectedResource?.skillFiles?.length" class="asset-dialog-section">
        <h3>附带文件 · 只读</h3>
        <details v-for="file in selectedResource.skillFiles" :key="file.name"><summary>{{ file.name }}</summary><pre class="skill-file-content">{{ file.encoding === 'base64' ? '已保留二进制附件，当前提供文件名。' : file.content }}</pre></details>
        <p>现有附带内容保留，复制时一并带入。脚本在本原型中不执行。</p>
      </section>
      <section v-if="resourceType === '技能' && selectedResource?.skillMetadata" class="asset-dialog-section">
        <h3>附带元数据 · 只读</h3><pre class="skill-file-content">{{ JSON.stringify(selectedResource.skillMetadata, null, 2) }}</pre>
      </section>
      <el-form-item v-if="resourceType === '可调用服务'" label="共享成员">
        <el-select v-model="recipientIds" aria-label="共享成员" multiple filterable clearable placeholder="选择共享对象">
          <el-option v-for="user in recipients" :key="user.id" :value="user.id" :label="user.name + ' · ' + user.department" />
        </el-select>
        <p class="resource-sharing-hint muted">共享后，成员可在资源库查看并绑定到自己的助理。移除成员并保存即可收回。</p>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="cancel">{{ inline ? '返回' : '取消' }}</el-button>
      <el-button v-if="quota?.allowed && !isDefault && !dirty" @click="setDefaultModel">设为默认</el-button>
      <el-button type="primary" :disabled="!displayName || configurationConflict || (inline && !dirty)" @click="save">{{ resourceType === '模型' ? '保存' : resourceType === '技能' ? '保存并生效' : saveLabel }}</el-button>
    </template>
  </AssetDialog>
  <el-dialog v-if="selectedResource && configurationConflict" v-model="reviewingLatest" title="核对最新技能配置" width="min(620px, 94vw)" append-to-body>
    <p>{{ selectedResource.name }} · {{ selectedResource.skillSlug }}</p>
    <p>{{ selectedResource.description }}</p>
    <pre class="skill-file-content">{{ selectedResource.skillInstructions }}</pre>
    <template #footer>
      <el-button @click="reviewingLatest = false">返回草稿</el-button>
      <el-button type="primary" @click="keepDraftOnLatest">已核对，继续编辑草稿</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.model-connection-fields h3 { margin: 0 0 12px; font-size: 14px; font-weight: 650; }
.skill-file-content { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 12px; }
.resource-sharing-hint { margin: 6px 0 0; line-height: 1.5; font-size: 12px; }
.resource-unavailable { margin: 0; padding: 8px 10px; border-radius: 6px; background: #fff7e8; color: #815218; }
</style>
