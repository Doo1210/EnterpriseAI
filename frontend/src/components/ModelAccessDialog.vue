<script setup lang="ts">
import { computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import ModelAccessForm from './ModelAccessForm.vue'
import { accessCapabilities, type ModelConnection, type ModelEntry } from '@/modelAccess'
import { modelCategoryOf } from '@/modelConfiguration'
import { capabilityConnectionId, type AdminConnection } from '@/stores/organizationAdminData'
import { usePlatformStore, type Resource } from '@/stores/platform'
import { useResourceManagementStore, type PublicModelAccessFields } from '@/stores/resourceManagement'

const props = defineProps<{ admin?: boolean; modelId?: string; connectionId?: string }>()
const emit = defineEmits<{ saved: [resource: Resource, created: boolean, ids: string[]] }>()
const open = defineModel<boolean>({ required: true })
const platform = usePlatformStore()
const management = useResourceManagementStore()
const models = computed(() => props.admin ? management.models : platform.resources.filter(item =>
  item.type === '模型' && item.scope !== 'organization' && item.ownerId === platform.currentUser.id))
const model = computed(() => models.value.find(item => item.id === props.modelId))
const connections = computed(() => new Map(platform.organizationConnections.filter(item => item.type === '模型').map(item => [item.id, item])))
function savedConnection(connection: AdminConnection): ModelConnection {
  return {
    provider: connection.modelProvider ?? 'openai-compatible', protocol: connection.modelProtocol ?? 'openai-chat',
    url: connection.endpoint, hasKey: management.hasConnectionCredential(connection),
  }
}
const preset = computed(() => {
  const connection = props.admin && props.connectionId && connections.value.get(props.connectionId)
  return connection ? savedConnection(connection) : undefined
})
function entry(item: Resource): ModelEntry {
  const link = props.admin && connections.value.get(capabilityConnectionId(item) ?? '')
  return {
    uid: item.id, group: modelCategoryOf(item), id: item.modelIdentifier ?? '', name: item.name,
    checked: item.status === '可用' && (!link || link.status === '正常'),
    ...(link ? savedConnection(link) : {
      provider: item.modelProvider ?? 'openai-compatible', protocol: item.modelProtocol ?? 'openai-chat',
      url: item.personalEndpoint ?? '', hasKey: !!item.personalCredentialRef,
    }),
  }
}
const catalog = computed(() => models.value.map(entry))
const selected = computed(() => catalog.value.find(item => item.uid === props.modelId))
watch(() => platform.currentUser.id, () => { open.value = false })
watch([open, model, () => props.modelId], ([active, item, id]) => {
  if (active && id && (!item || (!props.admin && !platform.resourceAccess(id).canEdit))) open.value = false
}, { immediate: true })

function fields(row: ModelEntry, token: string): PublicModelAccessFields {
  const current = model.value
  const existing = selected.value
  const unchanged = existing && row.id === existing.id && row.provider === existing.provider
    && row.protocol === existing.protocol && row.url === existing.url
  return {
    name: row.name, description: current?.description ?? '', modelIdentifier: row.id,
    modelCategory: row.group, modelCapabilities: unchanged && current?.modelCapabilities?.length
      ? [...current.modelCapabilities] : accessCapabilities(row),
    modelProvider: row.provider, modelProtocol: row.protocol,
    connectionId: (current ? capabilityConnectionId(current) : props.connectionId) ?? '',
    endpoint: row.url, credentialValue: token, tested: row.checked,
  }
}
function testIssue(row: ModelEntry, token: string) {
  if (props.admin) return management.publicModelAccessIssue(fields(row, token), props.modelId, true)
  return model.value?.statusBeforeSuspension !== undefined ? '模型已被管理员停用。' : ''
}
function submit(rows: ModelEntry[], token: string) {
  const id = props.modelId
  if (id && (!model.value || rows.length !== 1)) return '模型已变更，请重新打开。'
  const drafts = rows.map(row => fields(row, token))
  if (props.admin) {
    for (const draft of drafts) {
      const issue = management.publicModelAccessIssue(draft, id, draft.tested)
      if (issue) return issue
    }
  }
  const saved: Resource[] = []
  for (const draft of drafts) {
    const item = props.admin ? management.savePublicModelAccess(draft, id) : platform.savePersonalResource({
      type: '模型', name: draft.name, description: draft.description, modelCategory: draft.modelCategory,
      modelIdentifier: draft.modelIdentifier, modelProvider: draft.modelProvider || undefined,
      modelProtocol: draft.modelProtocol, modelCapabilities: draft.modelCapabilities, personalEndpoint: draft.endpoint,
      credentialValue: token, allowedUserIds: [], status: '未连接', tested: draft.tested,
    }, id)
    if (!item) return '无法保存「' + draft.name + '」，请核对权限和接入信息。'
    saved.push(item)
  }
  const pending = saved.filter(item => item.status === '未连接').length
  ElMessage.success((id ? '模型配置已保存' : '已保存 ' + saved.length + ' 个模型') + (pending ? '，' + pending + ' 个待检测' : ''))
  emit('saved', saved[0], !id, saved.map(item => item.id))
}

</script>

<template>
  <ModelAccessForm v-if="open && (!modelId || selected)" :key="modelId ?? connectionId"
    :admin="!!admin" :catalog="catalog" :item="selected" :preset="preset" :test-issue="testIssue"
    :submit="submit" @close="open = false" />
</template>
