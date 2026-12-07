<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Search } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox, ElOption, ElSelect } from 'element-plus'
import { FileText, IdCard, Sparkles, Wrench } from 'lucide-vue-next'
import AssistantIconPicker from '@/components/AssistantIconPicker.vue'
import AssistantIdField from '@/components/AssistantIdField.vue'
import AssistantSkillSettings from '@/components/AssistantSkillSettings.vue'
import AssistantToolSettings from '@/components/AssistantToolSettings.vue'
import FilterTabs from '@/components/FilterTabs.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { assistantPromptLimit, assistantPromptParts, containsPromptPartHeading, readAssistantPrompt, writeAssistantPrompt, type AssistantPromptPart } from '@/assistantPrompt'
import { resourceUnavailableReason } from '@/resourceAvailability'
import { isConversationModel } from '@/modelConfiguration'
import { usePlatformStore, type Assistant, type AssistantDraft, type Resource } from '@/stores/platform'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import { readConfigurationDraft, saveConfigurationDraft } from '@/resourceConfigurationDraft'

const sections = [
  { id: 'information', label: '基本信息', icon: IdCard, description: '设置助理的展示资料和默认模型。' },
  { id: 'instructions', label: '系统提示词', icon: FileText, description: '定义助理负责什么、怎么工作、遵守哪些规范。' },
  { id: 'skills', label: '技能', icon: Sparkles, description: '管理助理引用的技能，保存后在新会话生效。' },
  { id: 'tools', label: '工具', icon: Wrench },
] as const
type Section = (typeof sections)[number]['id']
const platform = usePlatformStore()
const route = useRoute()
const section = ref<Section>('information')
const sectionTitle = computed(() => sections.find(item => item.id === section.value)?.label)
const sectionDescription = computed(() => {
  const item = sections.find(item => item.id === section.value)
  return item && 'description' in item ? item.description : ''
})
const admin = useOrganizationAdminStore()
const inAdmin = computed(() => route.name === 'admin-assistant-configuration')
const backToAdmin = computed(() => inAdmin.value && route.query.from !== 'portal' && admin.canVisitAdmin('admin-assistants'))
const catalogAssistant = computed(() => backToAdmin.value ? platform.assistants.find(item => item.id === route.params.id) : undefined)
const listLocation = computed(() => backToAdmin.value
  ? { name: 'admin-assistants', query: { ownership: route.query.ownership ?? (catalogAssistant.value?.scope === 'organization' ? 'organization' : 'personal'),
    q: route.query.q, page: route.query.page } }
  : { name: 'personal-assistants', query: { scope: route.query.scope, q: route.query.q } })
const editable = computed(() => platform.editableAssistants.find(item => item.id === route.params.id))
const assistant = computed(() => {
  const item = editable.value
  if (!item || (inAdmin.value ? item.scope !== 'organization' : item.scope === 'organization' || route.query.view === '1')) return
  return item
})
const usable = computed(() => platform.visibleAssistants.find(item => item.id === route.params.id))
const sharedAssistant = computed(() => !inAdmin.value && !assistant.value && usable.value?.id !== platform.generalAssistant.id ? usable.value : undefined)
const builtInAssistant = computed(() => !inAdmin.value && route.params.id === platform.generalAssistant.id ? platform.generalAssistant : undefined)
const catalogSummary = computed<Assistant | undefined>(() => {
  const item = catalogAssistant.value
  if (!item || editable.value || usable.value) return
  return { id: item.id, userId: item.userId, scope: item.scope, name: item.name, description: item.description, icon: item.icon,
    instructions: '', resourceIds: [] }
})
const shownAssistant = computed(() => {
  if (!inAdmin.value) return assistant.value ?? sharedAssistant.value ?? editable.value ?? builtInAssistant.value
  return assistant.value ?? (catalogAssistant.value ? editable.value ?? usable.value ?? catalogSummary.value : undefined)
})
const visibleSections = computed(() => catalogSummary.value ? sections.slice(0, 1) : sections)
const maintenanceLocation = computed(() => {
  const item = editable.value
  if (inAdmin.value || assistant.value || !item) return
  const query = { scope: route.query.scope, q: route.query.q }
  return item.scope === 'organization'
    ? { name: 'admin-assistant-configuration', params: { id: item.id }, query: { ...query, from: 'portal' } }
    : { name: 'personal-assistant-configuration', params: { id: item.id }, query }
})
const hadOwnership = ref(false)
const draft = ref<AssistantDraft>(copyDraft())
const shownDraft = computed(() => assistant.value ? draft.value : copyDraft(shownAssistant.value))
const savedDraft = ref('')
const savedRevision = ref('')
const draftKey = computed(() => assistant.value && `ai-worker-draft:assistant:${platform.currentUser.id}:${assistant.value.id}`)
const draftStored = ref(false)
const nameError = ref('')
const promptPart = ref<AssistantPromptPart>('responsibility')
const promptDraft = ref(readAssistantPrompt(''))
const shownPrompt = computed(() => assistant.value ? promptDraft.value : readAssistantPrompt(shownAssistant.value?.instructions ?? ''))
const initialPrompt = ref('')
const promptChanged = computed(() => JSON.stringify(promptDraft.value) !== initialPrompt.value)
const promptText = computed(() => promptChanged.value ? writeAssistantPrompt(promptDraft.value) : draft.value.instructions)
const promptLength = computed(() => Array.from(promptText.value).length)
const promptError = computed(() => {
  if (!promptChanged.value) return ''
  if (promptLength.value > assistantPromptLimit) return '系统提示词不能超过 20,000 字符。'
  if (containsPromptPartHeading(promptDraft.value)) return '正文请使用其他小标题，岗位职责、作业流程和工作规范会自动生成。'
  return ''
})
const dirty = computed(() => !!assistant.value && (promptChanged.value || JSON.stringify(draft.value) !== savedDraft.value))
useUnsavedChanges(dirty, draftStored)
const configurationConflict = computed(() => !!assistant.value && platform.assistantConfigurationRevision(assistant.value) !== savedRevision.value)
const resourcesById = computed(() => new Map(platform.assistantBindableResources.map(resource => [resource.id, resource])))
const knownTypes = ref<Record<string, Resource['type']>>({})
const attachedIds = computed(() => [...new Set([...shownDraft.value.resourceIds, ...(shownDraft.value.disabledSkillIds ?? [])])])
const installedSkills = computed(() => attachedIds.value.flatMap(id => {
  const resource = resourcesById.value.get(id)
  const type = resource?.type ?? (assistant.value ? knownTypes.value[id] : resourceType(id))
  if (type !== '技能' && !shownDraft.value.disabledSkillIds?.includes(id)) return []
  return [{ id, resource, active: shownDraft.value.resourceIds.includes(id), reason: resourceUnavailableReason(resource), source: resource ? source(resource) : '' }]
}))
const unknownBindings = computed(() => draft.value.resourceIds.filter(id => !resourcesById.value.has(id) && !knownTypes.value[id]))
const models = computed(() => platform.visibleResources.filter(isConversationModel)
  .map(item => ({ item, quota: platform.modelQuota(item.id) })))
const defaultModel = 'follow-user-default'
const followAssistantModel = 'follow-assistant-default'
const personalModelId = computed(() => sharedAssistant.value && platform.sharedAssistantModelId(sharedAssistant.value.id))
const sharedDefaultModelName = computed(() => {
  const model = platform.assistantModelConfiguration(sharedAssistant.value)
  if (model.mode === 'default') return '跟随使用者默认模型'
  return models.value.find(({ item }) => item.id === model.id)?.item.name ?? '归属人指定的模型'
})
const modelChoice = computed({
  get: () => draft.value.modelSelection === 'specified' ? draft.value.modelId : defaultModel,
  set: (id: string | undefined) => {
    draft.value.modelSelection = id && id !== defaultModel ? 'specified' : 'default'
    draft.value.modelId = draft.value.modelSelection === 'specified' ? id : undefined
  },
})
const invalidModelReference = computed(() => draft.value.modelSelection === 'specified' && !!draft.value.modelId
  && !models.value.some(({ item }) => item.id === draft.value.modelId))
const modelStatus = computed(() => platform.modelSelectionStatus(assistant.value ? draft.value : shownAssistant.value))
const picker = ref<{ replacing?: string }>()
const pickerSelection = ref<string[]>([])
const pickerSearch = ref('')
const pickerScopes = [
  { value: 'all', label: '全部' }, { value: 'own', label: '我的' }, { value: 'shared', label: '共享' },
] as const
const pickerScope = ref<(typeof pickerScopes)[number]['value']>('all')
const pickerTitle = computed(() => picker.value?.replacing ? '替换技能' : '从资源库添加技能')
const pickerOptions = computed(() => {
  const boundIds = new Set(attachedIds.value)
  return platform.visibleResources.filter(resource => resource.type === '技能').map(resource => {
    const reason = resourceUnavailableReason(resource)
    const bound = boundIds.has(resource.id)
    return { resource, reason, status: bound ? '已添加' : resource.status, selectable: !bound && resource.status === '可用' && !reason,
      source: source(resource), owned: platform.resourceAccess(resource.id).isOwner }
  })
})
const filteredPickerOptions = computed(() => {
  const query = pickerSearch.value.trim().toLocaleLowerCase()
  return pickerOptions.value.filter(option => (pickerScope.value === 'all' || (pickerScope.value === 'own') === option.owned)
    && [option.resource.name, option.resource.description, option.source].some(value => value.toLocaleLowerCase().includes(query)))
})
const selectedIds = computed(() => pickerSelection.value.filter(id =>
  pickerOptions.value.some(option => option.resource.id === id && option.selectable)))

watch([() => route.params.id, () => platform.currentUser.id, () => !!assistant.value, () => !!catalogSummary.value, inAdmin], () => {
  const item = assistant.value
  if (item) hadOwnership.value = true
  const requested = route.query.section === '技能' ? 'skills' : route.query.section === '工具' ? 'tools' : route.query.section
  section.value = visibleSections.value.find(item => item.id === requested)?.id ?? 'information'
  promptPart.value = 'responsibility'
  picker.value = undefined
  loadDraft(item)
}, { immediate: true })
watch(() => draft.value.name, () => { nameError.value = '' })
watch([draft, promptText], () => {
  const key = draftKey.value
  if (!key) return
  if (dirty.value) {
    draftStored.value = saveConfigurationDraft(key, {
      revision: savedRevision.value, fields: { ...draft.value, instructions: promptText.value },
    })
  } else if (draftStored.value && !configurationConflict.value) {
    saveConfigurationDraft(key)
    draftStored.value = false
  }
}, { deep: true })

function copyDraft(item?: Assistant): AssistantDraft {
  const model = platform.assistantModelConfiguration(item)
  return { name: item?.name ?? '', description: item?.description ?? '', icon: item?.icon, instructions: item?.instructions ?? '',
    modelSelection: model.mode, modelId: model.mode === 'specified' ? model.id : undefined,
    resourceIds: [...new Set((item?.resourceIds ?? []).map(platform.canonicalBindingId))].filter(id => !platform.resources.some(resource => resource.id === id && resource.type === '模型')),
    disabledSkillIds: [...new Set(item?.disabledSkillIds ?? [])],
    allowedUserIds: [] }
}

function resourceType(id: string) {
  return platform.resolveConnectorId(id) ? '连接器' as const : platform.resources.find(resource => resource.id === id)?.type
}

function loadDraft(item?: Assistant, restore = true) {
  draft.value = copyDraft(item)
  savedDraft.value = JSON.stringify(draft.value)
  savedRevision.value = item ? platform.assistantConfigurationRevision(item) : ''
  const stored = restore && draftKey.value ? readConfigurationDraft<AssistantDraft>(draftKey.value) : undefined
  draftStored.value = !!stored
  if (stored) {
    draft.value = stored.fields
    savedRevision.value = stored.revision
  }
  knownTypes.value = Object.fromEntries(attachedIds.value.flatMap(id => {
    const type = resourceType(id)
    return type ? [[id, type]] : []
  }))
  promptDraft.value = readAssistantPrompt(draft.value.instructions)
  initialPrompt.value = JSON.stringify(promptDraft.value)
  nameError.value = ''
}
async function reloadConfiguration() {
  if (!assistant.value) return
  try {
    await ElMessageBox.confirm('读取最新配置会清除当前草稿。', '重新读取配置', {
      type: 'warning', confirmButtonText: '清除草稿并读取', cancelButtonText: '保留草稿',
    })
  } catch { return }
  const currentSection = section.value
  if (draftKey.value) saveConfigurationDraft(draftKey.value)
  loadDraft(assistant.value, false)
  section.value = currentSection
}

const reviewingLatest = ref(false)
function keepDraftOnLatest() {
  if (!assistant.value) return
  savedDraft.value = JSON.stringify(copyDraft(assistant.value))
  savedRevision.value = platform.assistantConfigurationRevision(assistant.value)
  if (draftKey.value) draftStored.value = saveConfigurationDraft(draftKey.value, {
    revision: savedRevision.value, fields: { ...draft.value, instructions: promptText.value },
  })
  reviewingLatest.value = false
}
function replaceBinding(id: string, replacementId?: string) {
  const wasDisabled = draft.value.disabledSkillIds?.includes(id)
  draft.value.disabledSkillIds = draft.value.disabledSkillIds?.filter(current => current !== id) ?? []
  draft.value.resourceIds = draft.value.resourceIds.filter(current => current !== id)
  if (replacementId && !attachedIds.value.includes(replacementId)) {
    if (wasDisabled) draft.value.disabledSkillIds.push(replacementId)
    else draft.value.resourceIds.push(replacementId)
  }
}
function toggleSkill(id: string, active: boolean) {
  const skill = installedSkills.value.find(item => item.id === id)
  if (!skill || skill.active === active || (active && skill.reason)) return
  replaceBinding(id)
  if (active) draft.value.resourceIds.push(id)
  else draft.value.disabledSkillIds?.push(id)
}
function toggleTool(id: string, active: boolean) {
  if (!active) {
    replaceBinding(id)
    return
  }
  const resource = resourcesById.value.get(id)
  if (resource?.type === '工具' && resource.status === '可用' && !draft.value.resourceIds.includes(id)) {
    knownTypes.value[id] = '工具'
    draft.value.resourceIds.push(id)
  }
}
function openPicker(replacing?: string) {
  pickerSelection.value = []
  pickerSearch.value = ''
  pickerScope.value = 'all'
  picker.value = { replacing }
}
function selectPickerOption(id: string, checked: boolean) {
  if (!checked) pickerSelection.value = pickerSelection.value.filter(current => current !== id)
  else if (picker.value?.replacing) pickerSelection.value = [id]
  else if (!pickerSelection.value.includes(id)) pickerSelection.value.push(id)
}
function applyPickerSelection() {
  const current = picker.value
  const ids = selectedIds.value
  const [first, ...others] = ids
  if (!current || !first) return
  if (current.replacing) replaceBinding(current.replacing, first)
  else draft.value.resourceIds.push(first, ...others)
  for (const id of ids) knownTypes.value[id] = '技能'
  picker.value = undefined
}
function source(resource: Resource) {
  return platform.resourceAccess(resource.id).sources.join('、') || '已授权'
}
function selectModel(modelId: string) {
  if (assistant.value) {
    modelChoice.value = modelId
    return
  }
  if (!sharedAssistant.value) return
  if (!platform.setSharedAssistantModel(sharedAssistant.value.id, modelId === followAssistantModel ? undefined : modelId)) {
    ElMessage.error('模型选择未保存，请检查助理使用权、模型状态和可用额度。')
    return
  }
  ElMessage.success('已保存个人模型选择')
}
function save() {
  const id = String(route.params.id)
  if (!assistant.value) { ElMessage.error('助理归属或权限已变更，当前账号无法保存。'); return false }
  if (configurationConflict.value) { ElMessage.warning('助理配置已被其他操作更新，草稿仍保留，请重新读取最新配置后编辑。'); return false }
  if (!draft.value.name.trim()) { section.value = 'information'; nameError.value = '请输入助理名称'; return false }
  if (draft.value.modelSelection === 'specified' && !draft.value.modelId) {
    section.value = 'information'
    ElMessage.warning('请选择要绑定的默认模型。')
    return false
  }
  if (promptError.value) {
    section.value = 'instructions'
    ElMessage.warning(promptError.value)
    return false
  }
  const saved = platform.savePersonalAssistant({ ...draft.value, instructions: promptText.value }, id, savedRevision.value)
  if (!saved) { ElMessage.error('保存失败：请检查最新归属、模型选择和新增资源的授权与可用状态。'); return false }
  const currentSection = section.value
  if (draftKey.value) saveConfigurationDraft(draftKey.value)
  loadDraft(saved, false)
  section.value = currentSection
  ElMessage.success('助理配置已保存，使用权限保持独立')
  return true
}
</script>

<template>
  <section class="page-surface page-with-control-inset assistant-configuration-page" :aria-label="assistant ? '配置助理' : '查看助理配置'">
    <PageHeader class="assistant-config-header" :title="shownAssistant?.name ?? '配置助理'"
      :parent="{ label: backToAdmin ? '助理' : '我的助理', to: listLocation }">
      <template v-if="shownAssistant" #actions>
        <template v-if="assistant">
          <span class="save-status muted" :class="{ dirty }" aria-live="polite">{{ dirty ? draftStored ? '个人草稿' : '草稿仅保留在当前页面' : '已生效' }}</span>
          <el-button type="primary" native-type="submit" form="assistant-config-form" :disabled="!dirty || configurationConflict">保存并生效</el-button>
        </template>
        <template v-else>
          <span class="save-status muted">{{ catalogSummary ? '配置摘要' : '只读配置' }}</span>
          <RouterLink v-if="maintenanceLocation" :to="maintenanceLocation" class="el-button">维护配置</RouterLink>
          <RouterLink v-if="usable" :to="{ path: '/work/chat', query: { assistant: shownAssistant.id } }" class="el-button el-button--primary">对话</RouterLink>
        </template>
      </template>
    </PageHeader>
    <div v-if="shownAssistant" class="page-body assistant-editor">
      <nav class="assistant-sections" aria-label="助理配置导航">
        <ul class="assistant-section-list">
          <li v-for="item in visibleSections" :key="item.id">
            <button type="button" class="assistant-section-button" :aria-current="section === item.id ? 'true' : undefined"
              aria-controls="assistant-config-form" @click="section = item.id">
              <component :is="item.icon" :size="16" :stroke-width="1.75" aria-hidden="true" />
              {{ item.label }}
            </button>
          </li>
        </ul>
      </nav>
      <el-form id="assistant-config-form" class="assistant-config-form" label-position="top" @submit.prevent="assistant && save()">
        <div class="section-header">
          <h2>{{ sectionTitle }}</h2>
          <p v-if="section === 'tools'">{{ assistant ? '保存后用于新会话。' : '调用时按你的权限检查。' }}</p>
          <p v-else-if="assistant && sectionDescription">{{ sectionDescription }}</p>
        </div>
        <div v-if="configurationConflict" class="configuration-conflict" role="status">
          <p>助理配置已被其他操作更新，当前草稿仍保留。请重新读取后编辑，避免覆盖最新配置。</p>
          <el-button size="small" @click="reviewingLatest = true">核对最新配置</el-button>
          <el-button size="small" @click="reloadConfiguration">重新读取配置</el-button>
        </div>
        <div v-if="section === 'information'" class="profile-fields">
          <section class="panel assistant-manage-card">
            <h3>助理资料</h3>
            <div class="profile-identity">
              <el-form-item label="图标"><AssistantIconPicker :model-value="shownDraft.icon" profile :read-only="!assistant"
                @update:model-value="draft.icon = $event" /></el-form-item>
              <div class="profile-text">
                <el-form-item label="名称" :error="nameError" :required="!!assistant">
                  <el-input :model-value="shownDraft.name" :readonly="!assistant" aria-label="助理名称" maxlength="60"
                    placeholder="例如：项目周报助理" @update:model-value="draft.name = $event" />
                </el-form-item>
                <el-form-item label="描述">
                  <el-input :model-value="shownDraft.description" :readonly="!assistant" aria-label="描述" type="textarea" :rows="7"
                    :placeholder="assistant ? '说明这个助理能帮你完成什么工作' : '暂无描述'" @update:model-value="draft.description = $event" />
                </el-form-item>
                <el-form-item label="助理 ID"><AssistantIdField :id="shownAssistant.id" /></el-form-item>
                <el-form-item v-if="backToAdmin" label="归属">
                  {{ shownAssistant.scope === 'organization' ? '企业组织' : platform.users.find(user => user.id === shownAssistant?.userId)?.name ?? '—' }}
                </el-form-item>
              </div>
            </div>
          </section>
          <section v-if="!catalogSummary" class="panel assistant-manage-card model-settings">
            <h3>默认模型</h3>
            <template v-if="sharedAssistant">
              <p class="muted">助理默认模型 · {{ sharedDefaultModelName }}</p>
              <p class="muted">你的模型选择即时保存，用于你与该助理的新会话。</p>
            </template>
            <p v-else-if="builtInAssistant" class="muted">跟随使用者的默认模型。</p>
            <p v-else class="muted">跟随使用者的默认模型，或从资源库指定一个模型。会话按使用者的权限和可用额度运行。</p>
            <el-select v-if="assistant || sharedAssistant" :model-value="sharedAssistant ? personalModelId ?? followAssistantModel : modelChoice"
              filterable :aria-label="sharedAssistant ? '我的会话模型' : '默认模型'" placeholder="选择默认模型" @update:model-value="selectModel">
              <el-option v-if="sharedAssistant" :value="followAssistantModel" label="跟随助理默认模型" />
              <el-option v-else :value="defaultModel" label="跟随使用者默认模型" />
              <el-option v-if="sharedAssistant && personalModelId && !models.some(({ item }) => item.id === personalModelId)"
                :value="personalModelId" label="原个人选择已不可用" disabled />
              <el-option v-else-if="assistant && invalidModelReference && draft.modelId" :value="draft.modelId" label="原指定模型已无权查看或已删除" disabled />
              <el-option v-for="{ item, quota } in models" :key="item.id" :value="item.id" :label="item.name" :disabled="!quota.allowed">
                <span class="model-option"><span>{{ item.name }}</span><small>{{ quota.reason || quota.summary }}</small></span>
              </el-option>
            </el-select>
            <p v-if="modelStatus.notice" class="binding-warning" role="status">{{ modelStatus.notice }}</p>
            <p v-if="modelStatus.reason" class="binding-warning" role="status">{{ modelStatus.reason }}</p>
            <p v-if="modelStatus.model" class="muted">当前账号使用时将选用 {{ modelStatus.model.name }}。</p>
          </section>
        </div>
        <section v-else-if="section === 'instructions'" class="panel assistant-manage-card instructions-layout">
          <FilterTabs v-model="promptPart" class="prompt-tabs" label="提示词分段" :options="assistantPromptParts" />
          <el-input v-for="part in assistantPromptParts" v-show="promptPart === part.value" :key="part.value"
            :model-value="shownPrompt[part.value]" :readonly="!assistant" :aria-label="part.label" :aria-invalid="!!promptError"
            type="textarea" :rows="16" :placeholder="assistant ? part.placeholder : '暂无内容'" @update:model-value="promptDraft[part.value] = $event" />
          <div v-if="assistant" class="prompt-footer">
            <p class="sharing-note">三段合为一份系统提示词，保存后用于新会话。</p>
            <span class="binding-meta" :class="{ 'binding-warning': promptError }">{{ promptLength.toLocaleString() }} / {{ assistantPromptLimit.toLocaleString() }}</span>
          </div>
          <p v-if="promptError" class="binding-warning prompt-error" role="status">{{ promptError }}</p>
        </section>
        <AssistantSkillSettings v-else-if="section === 'skills'" :skills="installedSkills" :read-only="!assistant" @add="openPicker()"
          @toggle="toggleSkill" @replace="openPicker" @remove="replaceBinding" />
        <AssistantToolSettings v-else-if="section === 'tools'" :enabled-ids="shownDraft.resourceIds" :read-only="!assistant" @toggle="toggleTool" />
        <div v-if="assistant && unknownBindings.length" class="unavailable-bindings">
          <p class="sharing-note">有 {{ unknownBindings.length }} 项已删除或无法识别的历史引用。</p>
          <el-button v-for="id in unknownBindings" :key="id" link @click="replaceBinding(id)">移除失效引用</el-button>
        </div>
      </el-form>
    </div>
    <div v-else class="page-body"><el-empty :description="hadOwnership ? '助理归属或权限已变更' : '该助理不存在或当前账号无权查看配置'" :image-size="84" /></div>
    <el-dialog v-if="assistant && configurationConflict" v-model="reviewingLatest" title="核对最新助理配置" width="min(660px, 94vw)" append-to-body>
      <p>{{ assistant.name }} · {{ assistant.description || '暂无描述' }}</p>
      <pre class="prompt-preview">{{ assistant.instructions }}</pre>
      <p class="muted">绑定资源：{{ assistant.resourceIds.join('、') || '无' }}</p>
      <template #footer>
        <el-button @click="reviewingLatest = false">返回草稿</el-button>
        <el-button type="primary" @click="keepDraftOnLatest">已核对，继续编辑草稿</el-button>
      </template>
    </el-dialog>
    <el-dialog :model-value="!!picker" :title="pickerTitle" width="min(540px, calc(100vw - 26px))"
      append-to-body align-center :close-on-click-modal="false" @update:model-value="(open: boolean) => { if (!open) picker = undefined }">
      <div v-if="picker" class="assistant-asset-picker">
        <FilterTabs v-model="pickerScope" label="技能资源范围" :options="pickerScopes" />
        <el-input v-model="pickerSearch" :prefix-icon="Search" aria-label="搜索资源" placeholder="搜索技能" clearable />
        <div v-if="filteredPickerOptions.length" class="asset-picker-options" :role="picker.replacing ? 'radiogroup' : 'group'" :aria-label="pickerTitle">
          <div v-for="option in filteredPickerOptions" :key="option.resource.id" class="asset-picker-option"
            :class="{ selected: selectedIds.includes(option.resource.id) }">
            <label class="asset-picker-choice">
              <input :type="picker.replacing ? 'radio' : 'checkbox'" name="assistant-picker-option"
                :aria-label="option.resource.name" :checked="selectedIds.includes(option.resource.id)" :disabled="!option.selectable"
                @change="selectPickerOption(option.resource.id, ($event.target as HTMLInputElement).checked)">
              <span class="asset-picker-icon"><Sparkles :size="16" aria-hidden="true" /></span>
              <span class="binding-info"><strong>{{ option.resource.name }}</strong>
                <span class="binding-meta">{{ option.source }} · {{ option.status }}</span>
                <span v-if="option.reason" class="binding-warning">{{ option.reason }}</span>
              </span>
            </label>
          </div>
        </div>
        <p v-else class="binding-empty">{{ pickerSearch.trim() ? '没有符合搜索条件的技能。' : '当前范围暂无已授权的技能。' }}</p>
      </div>
      <template #footer>
        <el-button @click="picker = undefined">取消</el-button>
        <el-button type="primary" :disabled="!selectedIds.length" @click="applyPickerSelection">
          {{ picker?.replacing ? '替换' : selectedIds.length ? `添加 ${selectedIds.length} 项` : '添加' }}
        </el-button>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
.assistant-configuration-page { display: flex; flex-direction: column; }
.save-status { font-size: 12px; white-space: nowrap; }
.save-status.dirty { color: var(--el-color-warning-dark-2); }
.save-status.dirty::before { display: inline-block; width: 6px; height: 6px; margin-inline-end: 6px; border-radius: 50%; background: currentColor; content: ''; }
.assistant-editor { display: grid; flex: 1; grid-template-columns: 160px minmax(0, 1fr); align-items: start; gap: 20px; }
.assistant-sections { align-self: stretch; min-width: 0; padding: 12px 8px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface-muted); }
.assistant-section-list { display: grid; gap: 2px; margin: 0; padding: 0; list-style: none; }
.assistant-section-button {
  display: flex; align-items: center; gap: 8px; width: 100%; min-height: 38px; padding: 7px 9px;
  border: 0; border-inline-start: 3px solid transparent; border-radius: 6px; background: transparent;
  color: var(--text-secondary); text-align: start; white-space: nowrap; font-size: 13px; font-weight: 550;
}
.assistant-section-button svg { flex: none; }
.assistant-section-button:hover { background: var(--surface-hover); color: var(--text); }
.assistant-section-button:focus-visible { outline-offset: -2px; }
.assistant-section-button[aria-current] { border-inline-start-color: var(--accent); background: var(--soft); color: var(--accent); font-weight: 650; }
.assistant-config-form { min-width: 0; }
.section-header { margin-bottom: 14px; }
.section-header h2 { margin: 0; font-size: 15px; font-weight: 700; line-height: 1.4; }
.section-header p { margin: 3px 0 0; color: var(--muted); font-size: 12px; line-height: 1.5; }
.assistant-manage-card { min-width: 0; padding: 16px 18px; border-radius: 10px; }
.assistant-manage-card h3 { margin: 0 0 12px; font-size: 13px; font-weight: 650; }
.profile-fields, .instructions-layout { display: grid; gap: 12px; }
.profile-fields :deep(.el-form-item) { margin-bottom: 0; }
.profile-fields :deep(.el-form-item__label) { color: var(--text-secondary); font-size: 13px; font-weight: 600; }
.profile-identity { display: grid; grid-template-columns: 176px minmax(0, 1fr); gap: 20px; align-items: start; }
.profile-identity > :deep(.el-form-item .el-form-item__content) { justify-content: center; }
.profile-text { display: grid; gap: 12px; min-width: 0; }
.instructions-layout { padding-top: 0; }
.prompt-tabs { width: 100%; gap: 16px; padding: 0; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; background: transparent; }
.prompt-tabs :deep(.page-segment) { border: 0; border-bottom: 3px solid transparent; border-radius: 0; background: transparent; color: var(--muted); }
.prompt-tabs :deep(.page-segment:has(input:checked)) { border-bottom-color: var(--accent); background: transparent; box-shadow: none; color: var(--accent); font-weight: 600; }
.prompt-tabs :deep(.page-segment > span) { display: flex; align-items: center; min-height: 43px; padding-inline: 6px; }
.instructions-layout :deep(.el-textarea__inner) { min-height: 350px; padding: 14px 16px; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; line-height: 1.75; }
.prompt-footer { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 4px 12px; }
.prompt-footer .sharing-note, .prompt-error { margin: 0; }
.prompt-error { font-size: 12px; }
.binding-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; padding: 10px 0; }
.binding-row + .binding-row { border-top: 1px solid var(--line); }
.binding-info { display: grid; flex: 1 1 160px; gap: 3px; min-width: 0; line-height: 1.5; overflow-wrap: anywhere; }
.binding-meta, .binding-empty, .sharing-note { color: var(--muted); font-size: 12px; }
.model-settings { display: grid; gap: 8px; }
.model-settings h3 { margin: 0; }
.model-settings p { margin: 0; font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; }
.model-settings .el-select { width: min(100%, 440px); }
.model-option { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.model-option small { font-size: 11px; color: var(--muted); }
.binding-warning { color: var(--el-color-warning-dark-2); }
.assistant-asset-picker { display: grid; gap: 12px; }
.assistant-asset-picker :deep(.page-segments) { justify-self: start; max-width: 100%; }
.asset-picker-options { display: grid; gap: 6px; max-height: min(48vh, 340px); overflow: auto; }
.asset-picker-option { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 12px; padding: 8px 10px; border: 1px solid var(--line); border-radius: var(--radius-surface); }
.asset-picker-option.selected { background: var(--soft); border-color: var(--accent); }
.asset-picker-choice { display: flex; align-items: center; flex: 1 1 150px; gap: 8px; min-width: 0; }
.asset-picker-choice input { margin: 0; accent-color: var(--accent); }
.asset-picker-icon { display: grid; place-items: center; flex: 0 0 30px; height: 30px; border-radius: 8px; background: var(--soft); color: var(--accent); }
.asset-picker-choice:has(input:disabled) strong { color: var(--muted); }
.asset-picker-choice .binding-warning { font-size: 12px; }
.binding-empty { margin: 0; padding: 10px 0; }
.sharing-note { margin: 6px 0 0; line-height: 1.5; }
.configuration-conflict { margin-bottom: 14px; padding: 12px; border-radius: 8px; background: var(--el-color-warning-light-9); line-height: 1.6; }
.configuration-conflict p { margin: 0 0 8px; }
.unavailable-bindings { margin-top: 8px; padding: 0 10px; border-radius: var(--radius-surface); background: var(--el-color-warning-light-9); }
@container (max-width: 640px) {
  .assistant-editor { grid-template-columns: minmax(0, 1fr); align-content: start; gap: 14px; }
  .assistant-sections { padding: 0; border: 0; border-radius: 0; background: transparent; }
  .assistant-section-button svg { display: none; }
  .assistant-section-list { display: flex; gap: 0; overflow-x: auto; border-bottom: 1px solid var(--line); scrollbar-width: thin; }
  .assistant-section-list > li { flex: 1 0 auto; }
  .assistant-section-button { justify-content: center; min-height: 40px; padding: 6px; border: 0; border-bottom: 2px solid transparent; border-radius: 0; }
  .assistant-section-button[aria-current] { border-bottom-color: var(--accent); background: transparent; }
}
@container (max-width: 440px) {
  .assistant-manage-card { padding: 12px; }
  .profile-identity { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .profile-identity > :deep(.el-form-item .el-form-item__content) { justify-content: flex-start; }
}
</style>
