<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { ownedResourceSections, type AssetDetailSection } from '@/assetDetailContent'
import { isConversationModel, modelCapabilities, modelCapabilityLabels, modelCategories, modelCategoryOf, modelIdentifierIssue, modelProtocols } from '@/modelConfiguration'
import { resourceUnavailableReason } from '@/resourceAvailability'
import { usePlatformStore } from '@/stores/platform'
import AssetDialog from './AssetDialog.vue'
import ResourceEditorDialog from './ResourceEditorDialog.vue'
import DetailBlock from './asset-details/DetailBlock.vue'

const props = defineProps<{ id?: string }>()
const emit = defineEmits<{ close: [] }>()
const platform = usePlatformStore()
const open = ref(!!props.id)
const resource = computed(() => platform.visibleResources.find(item => item.id === props.id && item.type === '模型'))
const canEdit = computed(() => !!resource.value && platform.resourceAccess(resource.value.id).canEdit)
const quota = computed(() => resource.value && isConversationModel(resource.value) ? platform.modelQuota(resource.value.id) : undefined)
const isDefault = computed(() => !!quota.value && platform.currentUser.defaultModelId === props.id)
const reason = computed(() => resource.value ? quota.value?.reason || resourceUnavailableReason(resource.value) : '')

const facts = computed(() => {
  const item = resource.value
  if (!item) return []
  const identifier = item.modelIdentifier ?? ''
  return [
    { label: '模型类型', value: modelCategories[modelCategoryOf(item)].label },
    { label: '状态', value: item.status },
    { label: '授权来源', value: platform.resourceAccess(item.id).sources.join('、') || '无' },
    { label: '模型 ID', value: modelIdentifierIssue(identifier) ? '待补录' : identifier },
    ...(item.modelCapabilities ? [{ label: '模型能力', value: modelCapabilities.filter(capability => item.modelCapabilities?.includes(capability))
      .map(capability => modelCapabilityLabels[capability]).join('、') || '未登记' }] : []),
    ...(item.modelProtocol ? [{ label: '接口协议', value: modelProtocols[item.modelProtocol] }] : []),
    ...(quota.value ? [{ label: '本人额度', value: quota.value.summary }] : []),
    ...(isDefault.value ? [{ label: '默认模型', value: '本人默认' }] : []),
  ]
})
const sections = computed<AssetDetailSection[]>(() => {
  const item = resource.value
  if (!item) return []
  const category = modelCategoryOf(item)
  if (category !== 'chat') return [{ title: '使用方式', description: modelCategories[category].usage }]
  const content = ownedResourceSections({ ...item, kind: 'resource' })
  if (!quota.value) return content
  const limits = quota.value.limits.map(limit => [limit.period === 'day' ? '每日' : '每月',
    `${limit.used} / ${limit.limit}`, String(limit.remaining), new Date(limit.resetAt).toLocaleString()])
  const usage = { title: '本人额度与用量', description: '当前用量按输入字符估算 Token。', columns: ['周期', '已用 / 限额', '剩余', '恢复时间'], rows: limits }
  return limits.length ? [usage, ...content] : content
})

watch([() => props.id, () => platform.currentUser.id], ([id]) => {
  open.value = !!id
})
watch(open, active => { if (!active && props.id) emit('close') })

function setDefaultModel() {
  if (props.id && platform.setDefaultModel(props.id)) ElMessage.success('已设为本人的默认模型')
  else ElMessage.warning('模型当前不可用，请检查授权或额度。')
}
</script>

<template>
  <ResourceEditorDialog v-if="canEdit" v-model="open" type="模型" :resource-id="id" />
  <AssetDialog v-else v-model="open" :title="resource?.name ?? '模型说明'" type="模型"
    context="模型说明" :description="resource?.description" :facts="facts">
    <template v-if="resource">
      <el-alert v-if="reason" type="warning" :closable="false" :title="reason" />
      <DetailBlock v-for="section in sections" :key="section.title" :section="section" />
    </template>
    <el-empty v-else description="当前模型不可查看" :image-size="80" />
    <template #footer>
      <el-button @click="open = false">关闭</el-button>
      <el-button v-if="quota?.allowed && !isDefault" type="primary" @click="setDefaultModel">设为默认</el-button>
    </template>
  </AssetDialog>
</template>
