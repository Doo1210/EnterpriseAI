<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { onBeforeRouteUpdate } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import AssetDialog from './AssetDialog.vue'
import { modelCategories, modelProtocols, type ModelProtocol } from '@/modelConfiguration'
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
const modelProtocol = ref<ModelProtocol>('openai-chat')
const resourceStatus = ref<Resource['status']>('可用')
const recipientIds = ref<string[]>([])
const testResult = ref<{ type: 'success' | 'error'; text: string }>()
const recipients = computed(() => platform.users.filter(user => user.id !== platform.currentUser.id && user.status !== 'disabled'))
const selectedResource = computed(() => platform.resources.find(item => item.id === resourceId.value
  && item.type === props.type && platform.resourceAccess(item.id).canEdit
  && (item.type !== '技能' || (item.scope === 'organization') === !!props.inline)))
const model = computed(() => props.type === '模型' ? selectedResource.value : undefined)
const quota = computed(() => model.value ? platform.modelQuota(model.value.id) : undefined)
const isDefault = computed(() => !!model.value && platform.currentUser.defaultModelId === model.value.id)
const modelFacts = computed(() => props.type === '模型' ? [
  { label: '模型类型', value: modelCategories.chat.label },
  ...(model.value && quota.value ? [{ label: '状态', value: model.value.status }, { label: '本人额度', value: quota.value.summary }] : []),
  ...(isDefault.value ? [{ label: '默认模型', value: '本人默认' }] : []),
] : undefined)
const title = computed(() => model.value?.name ?? formatTypeLabel(resourceId.value || props.type === '技能' ? '编辑' : '添加', props.type))
const inputNameLabel = computed(() => formatTypeLabel('', props.type, '名称'))
const saveLabel = computed(() => formatTypeLabel('保存', props.type))
const reason = computed(() => resourceUnavailableReason(selectedResource.value))
const formState = () => JSON.stringify([name.value, description.value, skillSlug.value, skillInstructions.value,
  endpoint.value, modelCredential.value, modelIdentifier.value, modelProtocol.value, resourceStatus.value, recipientIds.value])
const snapshot = ref('')
const savedRevision = ref('')
const draftStored = ref(false)
const skillDraftKey = computed(() => open.value && selectedResource.value?.type === '技能'
  ? `ai-worker-draft:skill:${platform.currentUser.id}:${selectedResource.value.id}` : undefined)
const skillFields = () => ({ name: name.value, description: description.value, instructions: skillInstructions.value, slug: skillSlug.value })
const configurationConflict = computed(() => !!skillDraftKey.value && !!selectedResource.value
  && savedRevision.value !== platform.skillConfigurationRevision(selectedResource.value))
const dirty = computed(() => open.value && formState() !== snapshot.value)
const { beforeClose, confirmDiscard } = useUnsavedChanges(dirty, draftStored)
onBeforeRouteUpdate((to, from) => to.path === from.path
  && ['type', 'tab', 'model', 'modelCategory'].some(key => to.query[key] !== from.query[key]) ? confirmDiscard() : true)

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
  modelIdentifier.value = item?.modelIdentifier ?? (item?.type === '模型' ? item.name : '')
  modelProtocol.value = item?.modelProtocol ?? 'openai-chat'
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
    savedRevision.value = stored.revision
  }
}, { immediate: true })
watch(() => platform.currentUser.id, () => { open.value = false })
watch(() => selectedResource.value?.id, (current, previous) => {
  if (previous && !current && resourceId.value === previous) open.value = false
})
watch(formState, () => {
  const key = skillDraftKey.value
  if (dirty.value) {
    testResult.value = undefined
    if (key) draftStored.value = saveConfigurationDraft(key, { revision: savedRevision.value, fields: skillFields() })
  } else if (key && draftStored.value && !configurationConflict.value) {
    saveConfigurationDraft(key)
    draftStored.value = false
  }
})

function loadFields(item?: Resource) {
  name.value = item?.name ?? ''
  description.value = item?.description ?? ''
  skillInstructions.value = item?.skillInstructions ?? ''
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
  draftStored.value = saveConfigurationDraft(skillDraftKey.value, { revision: savedRevision.value, fields: skillFields() })
  reviewingLatest.value = false
}

function formatTypeLabel(prefix: string, type: Resource['type'], suffix = '') {
  return `${prefix}${type}${suffix}`
}

async function cancel() {
  if (await confirmDiscard()) open.value = false
}

function persist() {
  if (!name.value.trim() || configurationConflict.value) return
  if (props.type === '技能' && skillSlug.value.trim() && !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(skillSlug.value.trim().replace(/^\//, ''))) {
    ElMessage.error('技能标识以小写字母或数字开头，支持小写字母、数字、短横线和下划线，最多 64 位。')
    return
  }
  if (props.type === '模型' && (!resourceId.value || endpoint.value) && !validResourceEndpoint(endpoint.value.trim())) {
    ElMessage.error('请输入完整的 HTTP 或 HTTPS 模型接入地址。')
    return
  }
  if (props.type === '模型' && !modelIdentifier.value.trim()) return void ElMessage.error('请输入模型标识。')
  const created = !resourceId.value
  const item = platform.savePersonalResource({
    name: name.value,
    description: description.value,
    skillInstructions: skillInstructions.value,
    skillSlug: skillSlug.value,
    personalEndpoint: endpoint.value,
    credentialValue: modelCredential.value,
    modelIdentifier: modelIdentifier.value,
    modelProtocol: modelProtocol.value,
    type: props.type,
    status: props.type === '模型' ? selectedResource.value?.status ?? '未连接' : resourceStatus.value,
    allowedUserIds: recipientIds.value,
  }, resourceId.value, skillDraftKey.value ? savedRevision.value : undefined)
  if (!item) {
    ElMessage.error(`无法保存${props.type}，请检查最新归属权限${props.type === '技能' ? '及本人技能标识是否重复' : '和配置条件'}。`)
    return
  }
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
  if (!persist()) return
  if (!props.inline) open.value = false
  ElMessage.success(creating ? `已添加${props.type}` : `${props.type}已更新`)
}

function testConnection() {
  const needsSave = !resourceId.value || dirty.value
  const item = needsSave ? persist() : selectedResource.value
  if (!item) return
  const error = platform.testPersonalModel(item.id)
  testResult.value = error
    ? { type: 'error', text: needsSave ? `配置已保存。${error}` : error }
    : { type: 'success', text: '模拟连接检查通过，尚未调用真实服务。' }
}

function setDefaultModel() {
  if (model.value && platform.setDefaultModel(model.value.id)) ElMessage.success('已设为本人的默认模型')
  else ElMessage.warning('模型当前不可用，请检查授权或额度。')
}
</script>

<template>
  <AssetDialog v-model="open" :type="resourceType" :title="title" :inline="inline" :before-close="beforeClose" :context="model ? '个人模型' : undefined" :facts="modelFacts">
    <p v-if="selectedResource && reason" class="resource-unavailable">{{ reason }}</p>
    <p v-if="resourceType === '技能' && dirty" class="muted" role="status">{{ draftStored ? '个人草稿' : '草稿仅保留在当前页面' }} · 保存后生效</p>
    <div v-if="configurationConflict" class="resource-unavailable" role="status">
      <p>技能配置已更新，当前草稿仍保留。</p>
      <el-button size="small" @click="reviewingLatest = true">核对最新配置</el-button>
      <el-button size="small" @click="reloadSkill">重新读取配置</el-button>
    </div>
    <el-form label-position="top" @submit.prevent="save">
      <el-form-item :label="inputNameLabel" required><el-input v-model="name" :maxlength="resourceType === '技能' ? undefined : 60" :aria-label="inputNameLabel" :placeholder="formatTypeLabel('输入', resourceType, '名称')" /></el-form-item>
      <div v-if="!['技能', '模型'].includes(resourceType)">
        <el-form-item label="状态"><el-select v-model="resourceStatus" aria-label="状态" :disabled="selectedResource?.statusBeforeSuspension !== undefined"><el-option v-for="status in statuses" :key="status" :value="status" :label="status" /></el-select></el-form-item>
      </div>
      <el-form-item label="用途说明"><el-input v-model="description" type="textarea" :rows="4" :maxlength="resourceType === '技能' ? 1024 : 400" :placeholder="formatTypeLabel('说明该', resourceType, '的适用场景')" /></el-form-item>
      <el-form-item v-if="resourceType === '技能'" label="技能标识">
        <el-input v-model="skillSlug" maxlength="65" aria-label="技能标识" placeholder="例如 meeting-summary；留空自动生成" />
        <p class="resource-sharing-hint muted">同一归属内唯一。支持小写字母、数字、短横线和下划线。</p>
      </el-form-item>
      <template v-if="resourceType === '模型'">
        <p class="resource-sharing-hint muted">个人模型仅本人可用，凭据保存后不回显。连接检查为原型模拟。</p>
        <el-form-item label="模型标识" required><el-input v-model="modelIdentifier" aria-label="模型标识" placeholder="服务提供方的模型 ID" /></el-form-item>
        <el-form-item label="接口协议" required><el-select v-model="modelProtocol" aria-label="接口协议"><el-option v-for="(label, value) in modelProtocols" :key="value" :value="value" :label="label" /></el-select></el-form-item>
        <el-form-item label="模型接入地址" :required="!resourceId">
          <el-input v-model="endpoint" placeholder="https://models.example.com/v1" />
        </el-form-item>
        <el-form-item label="模型凭据">
          <el-input v-model="modelCredential" type="password" autocomplete="off"
            :placeholder="selectedResource?.personalCredentialRef ? '已录入，留空保留当前凭据' : '输入演示凭据'" />
        </el-form-item>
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
      <el-form-item v-if="['知识', '可调用服务'].includes(resourceType)" label="共享成员">
        <el-select v-model="recipientIds" aria-label="共享成员" multiple filterable clearable placeholder="选择共享对象">
          <el-option v-for="user in recipients" :key="user.id" :value="user.id" :label="user.name + ' · ' + user.department" />
        </el-select>
        <p class="resource-sharing-hint muted">共享后，成员可在资源库查看并绑定到自己的助理。移除成员并保存即可收回。</p>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-alert v-if="testResult" class="model-test-result" :type="testResult.type" :title="testResult.text" :closable="false" show-icon />
      <el-button @click="cancel">{{ inline ? '返回' : '取消' }}</el-button>
      <el-button v-if="quota?.allowed && !isDefault && !dirty" @click="setDefaultModel">设为默认</el-button>
      <el-button v-if="resourceType === '模型'" :disabled="!name.trim()" @click="testConnection">
        {{ resourceId && !dirty ? '测试连接' : '保存并测试' }}
      </el-button>
      <el-button type="primary" :disabled="!name.trim() || configurationConflict || (inline && !dirty)" @click="save">{{ resourceType === '技能' ? '保存并生效' : saveLabel }}</el-button>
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
.model-test-result { flex: 0 0 100%; text-align: start; }
.skill-file-content { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 12px; }
.resource-sharing-hint { margin: 6px 0 0; line-height: 1.5; font-size: 12px; }
.resource-unavailable { margin: 0; padding: 8px 10px; border-radius: 6px; background: #fff7e8; color: #815218; }
</style>
