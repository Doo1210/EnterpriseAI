<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Search } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox, ElOption, ElSelect } from 'element-plus'
import { BookOpen, FileText, IdCard, Link2, Puzzle, Sparkles, Wrench, type LucideIcon } from 'lucide-vue-next'
import AdminAssistantConversation from '@/components/AdminAssistantConversation.vue'
import AssistantIconPicker from '@/components/AssistantIconPicker.vue'
import AssistantIdField from '@/components/AssistantIdField.vue'
import AssistantSkillSettings from '@/components/AssistantSkillSettings.vue'
import AssistantToolSettings from '@/components/AssistantToolSettings.vue'
import FilterTabs from '@/components/FilterTabs.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { assistantExtensionInstances } from '@/assetDetailContent'
import { assistantPromptLimit, assistantPromptParts, containsPromptPartHeading, readAssistantPrompt, writeAssistantPrompt, type AssistantPromptPart } from '@/assistantPrompt'
import { resourceUnavailableReason } from '@/resourceAvailability'
import { formatEffectivePermissions } from '@/resourceGovernance'
import { capabilityExtensionIcons, memberResourceBreadcrumbs } from '@/resourceNavigation'
import { isConversationModel } from '@/modelConfiguration'
import { activeConfiguration } from '@/stores/organizationAdminData'
import { usePlatformStore, type Assistant, type AssistantDraft, type Resource } from '@/stores/platform'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import { readConfigurationDraft, saveConfigurationDraft } from '@/resourceConfigurationDraft'

const baseSections = [
  { id: 'information', label: '基本信息', icon: IdCard, description: '设置助理的展示资料和默认模型。' },
  { id: 'instructions', label: '系统提示词', icon: FileText, description: '定义助理负责什么、怎么工作、遵守哪些规范。' },
  { id: 'skills', label: '技能', icon: Sparkles, description: '管理助理引用的技能，保存后在新会话生效。' },
  { id: 'tools', label: '工具', icon: Wrench },
] as const
const knowledgeSection = { id: 'knowledge', label: '知识', icon: BookOpen, description: '选择助理可引用的知识库。实际使用时检查使用者的知识引擎和知识库权限。' } as const
const referencesSection = { id: 'references', label: '连接器与其他引用', icon: Link2 } as const
type Section = (typeof baseSections)[number]['id'] | typeof knowledgeSection.id | typeof referencesSection.id | `extension:${string}`
interface ConfigurationSection {
  id: Section
  label: string
  icon: LucideIcon
  description?: string
  extensionId?: string
}
const platform = usePlatformStore()
const access = useAssetAccessStore()
const route = useRoute()
const section = ref<Section>('information')
const admin = useOrganizationAdminStore()
const memberDetail = computed(() => route.name === 'admin-member-assistant-detail')
const inAdmin = computed(() => memberDetail.value || route.name === 'admin-assistant-configuration')
const backToAdmin = computed(() => inAdmin.value && route.query.from !== 'portal' && admin.canVisitAdmin('admin-assistants'))
const catalogAssistant = computed(() => {
  if (memberDetail.value) {
    const item = admin.assistantForResourceMember(route.params.id, route.params.memberId)
    return item?.scope === 'organization' ? activeConfiguration(item) : item
  }
  if (!backToAdmin.value) return
  return platform.assistants.find(item => item.id === route.params.id && (item.scope === 'organization'
    || (route.query.memberResourceOwner === item.userId && admin.resourceMemberFor(item.userId))))
})
const resourceMember = computed(() => {
  if (memberDetail.value) return admin.resourceMemberFor(route.params.memberId)
  if (catalogAssistant.value?.scope !== 'organization') return admin.resourceMemberFor(catalogAssistant.value?.userId)
})
const parent = computed(() => {
  if (resourceMember.value) return memberResourceBreadcrumbs(resourceMember.value, 'assistant', route.query)
  return backToAdmin.value
    ? { label: '助理', to: { name: 'admin-assistants', query: { q: route.query.q, page: route.query.page } } }
    : { label: '我的助理', to: { name: 'personal-assistants', query: { scope: route.query.scope, q: route.query.q } } }
})
const editable = computed(() => platform.editableAssistants.find(item => item.id === route.params.id))
const assistant = computed(() => {
  const item = editable.value
  if (!item || memberDetail.value || (inAdmin.value ? item.scope !== 'organization' : item.scope === 'organization' || route.query.view === '1')) return
  return item
})
const usable = computed(() => platform.visibleAssistants.find(item => item.id === route.params.id))
const viewedAssistant = computed(() => !inAdmin.value && route.query.view === '1' ? usable.value : undefined)
const catalogSummary = computed<Assistant | undefined>(() => {
  const item = catalogAssistant.value
  if (!item || assistant.value) return
  return { id: item.id, userId: item.userId, scope: item.scope, name: item.name, description: item.description, icon: item.icon,
    instructions: '', resourceIds: [] }
})
const shownAssistant = computed(() => assistant.value ?? viewedAssistant.value ?? catalogSummary.value)
const importedAssistant = computed(() => backToAdmin.value && !memberDetail.value && catalogAssistant.value?.deployment
  ? catalogAssistant.value : undefined)
const deploymentBlockers = computed(() => importedAssistant.value ? platform.organizationResourceIssues(importedAssistant.value.id) : [])
const activationBlockers = computed(() => importedAssistant.value ? platform.organizationResourceIssues(importedAssistant.value.id, 'enable') : [])
function toggleImportedAssistant() {
  const item = importedAssistant.value
  if (!item) return
  if (!platform.setImportedResourceEnabled(item.id, item.enabled === false)) ElMessage.error(activationBlockers.value.join('；') || '无法更新助理状态。')
}
const hadOwnership = ref(false)
const draft = ref<AssistantDraft>(copyDraft())
const shownDraft = computed(() => assistant.value ? draft.value : copyDraft(shownAssistant.value))
const otherReferences = computed(() => viewedAssistant.value ? shownDraft.value.resourceIds.flatMap(id => {
  const type = resourceType(id)
  if (type === '技能' || type === '工具' || type === '知识' || shownDraft.value.disabledSkillIds?.includes(id)) return []
  return [platform.runtimeBinding(id)]
}) : [])
const visibleSections = computed<readonly ConfigurationSection[]>(() => {
  if (catalogSummary.value) return baseSections.slice(0, 1)
  if (viewedAssistant.value) return [...baseSections, knowledgeSection, referencesSection]
  if (inAdmin.value) return [...baseSections, knowledgeSection]

  const enabledExtensions = platform.capabilityExtensions.filter(item => access.canOpenExtension(item.id))
  return [...baseSections, ...enabledExtensions.map((item): ConfigurationSection => item.id === 'knowledge' ? knowledgeSection : {
    id: `extension:${item.id}`,
    extensionId: item.id,
    label: 'directoryName' in item ? item.directoryName : item.name,
    icon: capabilityExtensionIcons.get(item.id) ?? Puzzle,
  })]
})
const activeSection = computed(() => visibleSections.value.find(item => item.id === section.value))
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
  const reason = viewedAssistant.value && type === '技能'
    ? platform.runtimeBinding(id, platform.currentUser.id, undefined, viewedAssistant.value).reason
    : resourceUnavailableReason(resource)
  return [{ id, resource, active: shownDraft.value.resourceIds.includes(id), reason, source: resource ? source(resource) : '' }]
}))
const knowledgeOptions = computed(() => {
  const libraries = platform.assistantBindableResources.filter(item => item.type === '知识')
  const bound = new Set(shownDraft.value.resourceIds)
  const boundLibraries = [...bound].filter(id => (assistant.value ? knownTypes.value[id] : resourceType(id)) === '知识')
  const ids = new Set(assistant.value ? [...libraries.map(item => item.id), ...boundLibraries] : boundLibraries)
  return [...ids].map(id => {
    const resource = resourcesById.value.get(id)
    const binding = platform.runtimeBinding(id)
    return { id, description: resource?.description, name: resource?.name ?? binding.name ?? '不可用的知识库',
      canUse: binding.canUse, reason: binding.reason, bound: bound.has(id) }
  })
})
const bindingOptions = computed(() => {
  if (section.value === 'knowledge') return knowledgeOptions.value
  const extensionId = activeSection.value?.extensionId
  if (!extensionId) return []
  return [...assistantExtensionInstances.values()].filter(item => item.extensionId === extensionId).map(item => {
    const { canUse, reason } = platform.runtimeBinding(item.id)
    return { ...item, canUse, reason, bound: draft.value.resourceIds.includes(item.id) }
  })
})
const bindingEmpty = computed(() => {
  if (section.value !== 'knowledge') return '暂无可引用的实例。'
  if (!assistant.value) return '尚未引用知识库。'
  return platform.canUseKnowledgeEngine() ? '暂无已获授权的知识库。' : '当前账号无法使用知识引擎。'
})
const unknownBindings = computed(() => draft.value.resourceIds.filter(id => !resourcesById.value.has(id)
  && !knownTypes.value[id] && !assistantExtensionInstances.has(id)))
const models = computed(() => platform.visibleResources.filter(isConversationModel)
  .map(item => ({ item, quota: platform.modelQuota(item.id) })))
const defaultModel = 'follow-user-default'
const modelChoice = computed({
  get: () => draft.value.modelSelection === 'specified' ? draft.value.modelId : defaultModel,
  set: (id: string | undefined) => {
    draft.value.modelSelection = id && id !== defaultModel ? 'specified' : 'default'
    draft.value.modelId = draft.value.modelSelection === 'specified' ? id : undefined
  },
})
const invalidModelReference = computed(() => draft.value.modelSelection === 'specified' && !!draft.value.modelId
  && !models.value.some(({ item }) => item.id === draft.value.modelId))
const savedModelLabel = computed(() => {
  if (shownDraft.value.modelSelection !== 'specified') return '跟随使用者默认模型'
  const model = resourcesById.value.get(shownDraft.value.modelId ?? '')
  return model ? `指定模型 · ${model.name}` : '指定模型 · 当前不可查看'
})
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
    const { owned, sources, grant } = platform.skillCatalogAccess(resource)
    const authorization = grant ? `${grant.authorizationLabel} ｜ ${formatEffectivePermissions(grant.permissions)}` : ''
    return { resource, reason, bound, owned, authorization, sources, selectable: !bound && resource.status === '可用' && !reason }
  })
})
const filteredPickerOptions = computed(() => {
  const query = pickerSearch.value.trim().toLocaleLowerCase()
  return pickerOptions.value.filter(option => (pickerScope.value === 'all' || (pickerScope.value === 'own') === option.owned)
    && [option.resource.name, option.resource.description, option.authorization, option.sources.join('、') || '已授权']
      .some(value => value.toLocaleLowerCase().includes(query)))
})
const selectedIds = computed(() => pickerSelection.value.filter(id =>
  pickerOptions.value.some(option => option.resource.id === id && option.selectable)))

watch([() => route.params.id, () => platform.currentUser.id, () => !!assistant.value, () => !!viewedAssistant.value, () => !!catalogSummary.value, inAdmin], () => {
  const item = assistant.value
  if (item) hadOwnership.value = true
  const requested = route.query.section === '技能' ? 'skills' : route.query.section === '工具' ? 'tools'
    : route.query.section === '知识' ? 'knowledge' : route.query.section
  section.value = visibleSections.value.find(item => item.id === requested
    || (item.extensionId && (item.extensionId === requested || item.label === requested)))?.id ?? 'information'
  promptPart.value = 'responsibility'
  picker.value = undefined
  loadDraft(item)
}, { immediate: true })
watch(visibleSections, items => {
  if (!items.some(item => item.id === section.value)) section.value = 'information'
})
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
function toggleInstance(id: string, enabled: boolean) {
  if (!assistant.value) return
  if (!enabled) {
    replaceBinding(id)
    return
  }
  const option = bindingOptions.value.find(item => item.id === id)
  if (!option?.canUse || option.bound) return
  if (section.value === 'knowledge') knownTypes.value[id] = '知识'
  draft.value.resourceIds.push(id)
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
  ElMessage.success('助理配置已保存')
  return true
}
</script>

<template>
  <section class="page-surface page-with-control-inset configuration-page" :aria-label="assistant ? '配置助理' : '查看助理配置'">
    <PageHeader class="assistant-config-header" :title="shownAssistant?.name ?? '配置助理'" :parent="parent">
      <template v-if="shownAssistant" #actions>
        <AdminAssistantConversation v-if="inAdmin && shownAssistant.scope === 'organization'" :assistant-id="shownAssistant.id" :name="shownAssistant.name" />
        <el-button v-if="importedAssistant && admin.isAdmin"
          :disabled="importedAssistant.enabled === false && activationBlockers.length > 0" @click="toggleImportedAssistant">
          {{ importedAssistant.enabled === false ? '启用' : '停用' }}
        </el-button>
        <template v-if="assistant">
          <span class="save-status muted" :class="{ dirty }" aria-live="polite">{{ dirty ? draftStored ? '个人草稿' : '草稿仅保留在当前页面' : '已生效' }}</span>
          <el-button type="primary" native-type="submit" form="assistant-config-form" :disabled="!dirty || configurationConflict">保存并生效</el-button>
        </template>
        <template v-else>
          <span class="save-status muted">{{ catalogSummary ? '配置摘要' : '只读配置' }}</span>
          <RouterLink v-if="usable && (!inAdmin || shownAssistant.scope !== 'organization')"
            :to="{ path: '/work/chat', query: { assistant: shownAssistant.id } }" class="el-button el-button--primary">对话</RouterLink>
        </template>
      </template>
    </PageHeader>
    <div v-if="shownAssistant" class="page-body configuration-layout">
      <nav class="configuration-navigation" aria-label="助理配置导航">
        <ul class="configuration-section-list">
          <li v-for="item in visibleSections" :key="item.id">
            <button type="button" class="configuration-section-button" :aria-current="section === item.id ? 'true' : undefined"
              aria-controls="assistant-config-form" @click="section = item.id">
              <component :is="item.icon" :size="16" :stroke-width="1.75" aria-hidden="true" />
              <span class="configuration-section-label" :title="item.extensionId ? item.label : undefined">{{ item.label }}</span>
            </button>
          </li>
        </ul>
      </nav>
      <el-form id="assistant-config-form" class="configuration-content" label-position="top" @submit.prevent="assistant && save()">
        <div class="configuration-heading">
          <h2>{{ activeSection?.label }}</h2>
          <p v-if="section === 'tools'">{{ assistant ? '工具按助理创建人的权限调用。启停设置保存后用于新会话。' : '此助理按创建人的权限调用已启用的工具。' }}</p>
          <p v-else-if="assistant && activeSection?.description">{{ activeSection.description }}</p>
        </div>
        <div v-if="deploymentBlockers.length" class="configuration-conflict" role="status">{{ deploymentBlockers.join('；') }}</div>
        <div v-if="configurationConflict" class="configuration-conflict" role="status">
          <p>助理配置已被其他操作更新，当前草稿仍保留。请重新读取后编辑，避免覆盖最新配置。</p>
          <el-button size="small" @click="reviewingLatest = true">核对最新配置</el-button>
          <el-button size="small" @click="reloadConfiguration">重新读取配置</el-button>
        </div>
        <div v-if="section === 'information'" class="profile-fields">
          <section class="panel configuration-panel">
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
          <section v-if="!catalogSummary" class="panel configuration-panel model-settings">
            <h3>默认模型</h3>
            <p v-if="assistant" class="muted">跟随使用者的默认模型，或从资源库指定一个模型。会话按使用者的权限和可用额度运行。</p>
            <el-select v-if="assistant" v-model="modelChoice" filterable aria-label="默认模型" placeholder="选择默认模型">
              <el-option :value="defaultModel" label="跟随使用者默认模型" />
              <el-option v-if="invalidModelReference && draft.modelId" :value="draft.modelId" label="原指定模型已无权查看或已删除" disabled />
              <el-option v-for="{ item, quota } in models" :key="item.id" :value="item.id" :label="item.name" :disabled="!quota.allowed">
                <span class="model-option"><span>{{ item.name }}</span><small>{{ quota.reason || quota.summary }}</small></span>
              </el-option>
            </el-select>
            <p v-else>{{ savedModelLabel }}</p>
            <p v-if="modelStatus.notice" class="binding-warning" role="status">{{ modelStatus.notice }}</p>
            <p v-if="modelStatus.reason" class="binding-warning" role="status">{{ modelStatus.reason }}</p>
            <p v-if="modelStatus.model" class="muted">当前账号使用时将选用 {{ modelStatus.model.name }}。</p>
          </section>
        </div>
        <section v-else-if="section === 'instructions'" class="panel configuration-panel instructions-layout">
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
        <AssistantToolSettings v-else-if="section === 'tools' && shownAssistant" :assistant="shownAssistant" :enabled-ids="shownDraft.resourceIds" :read-only="!assistant"
          :show-bound-tool-names="backToAdmin && !!assistant" @toggle="toggleTool" />
        <section v-else-if="section === 'knowledge' || activeSection?.extensionId" class="panel configuration-panel"
          :aria-label="section === 'knowledge' ? '助理知识库' : `助理${activeSection?.label}配置`">
          <div v-for="item in bindingOptions" :key="item.id" class="binding-row">
            <div class="binding-info">
              <strong>{{ item.name }}</strong>
              <span v-if="item.description" class="binding-meta">{{ item.description }}</span>
              <span v-if="item.reason" class="binding-warning binding-meta">{{ item.reason }}</span>
            </div>
            <el-checkbox v-if="assistant" :model-value="item.bound" :disabled="!item.bound && !item.canUse"
              :aria-label="`引用 ${item.name}`" @update:model-value="toggleInstance(item.id, Boolean($event))">引用</el-checkbox>
            <el-tag v-else size="small" effect="plain">已引用</el-tag>
          </div>
          <p v-if="!bindingOptions.length" class="binding-empty">{{ bindingEmpty }}</p>
        </section>
        <section v-else-if="section === 'references'" class="panel configuration-panel" aria-label="连接器与其他引用">
          <div v-for="item in otherReferences" :key="item.id" class="binding-row">
            <div class="binding-info">
              <strong>{{ item.name ?? (item.status === '已删除' ? '失效的资源引用' : `未授权的${item.type ?? '资源'}`) }}</strong>
              <span v-if="item.reason" class="binding-warning binding-meta">{{ item.reason }}</span>
            </div>
            <el-tag size="small" effect="plain" :type="item.canUse ? 'success' : 'warning'">{{ item.status }}</el-tag>
          </div>
          <p v-if="!otherReferences.length" class="binding-empty">尚未配置连接器或其他引用。</p>
        </section>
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
                <span v-if="option.authorization" class="binding-meta">{{ option.authorization }}</span>
                <span v-if="option.bound" class="binding-meta">已添加</span>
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
.configuration-section-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.configuration-heading h2 { overflow-wrap: anywhere; }
.save-status { font-size: 12px; white-space: nowrap; }
.save-status.dirty { color: var(--el-color-warning-dark-2); }
.save-status.dirty::before { display: inline-block; width: 6px; height: 6px; margin-inline-end: 6px; border-radius: 50%; background: currentColor; content: ''; }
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
@container (max-width: 440px) {
  .profile-identity { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .profile-identity > :deep(.el-form-item .el-form-item__content) { justify-content: flex-start; }
}
</style>

<style scoped src="../configurationLayout.css"></style>
