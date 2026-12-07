<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { assetRequestStatus, type DiscoverableAsset } from '@/assetAccess'
import { ownedResourceSections, publicResourceSections, type AssetDetailSection } from '@/assetDetailContent'
import { isConversationModel, modelCategories, modelCategoryOf, modelProtocols } from '@/modelConfiguration'
import { resourceUnavailableReason } from '@/resourceAvailability'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { usePlatformStore } from '@/stores/platform'
import AssetDialog from './AssetDialog.vue'
import ResourceEditorDialog from './ResourceEditorDialog.vue'
import DetailBlock from './asset-details/DetailBlock.vue'

const props = defineProps<{ id?: string }>()
const emit = defineEmits<{ close: [] }>()
const platform = usePlatformStore()
const access = useAssetAccessStore()
const open = ref(!!props.id)
const applying = ref(false)
const purpose = ref('')
const resource = computed(() => platform.visibleResources.find(item => item.id === props.id && item.type === '模型'))
const canEdit = computed(() => !!resource.value && platform.resourceAccess(resource.value.id).canEdit)
const listing = computed(() => access.discoveryEntries.find(({ asset }) => asset.id === props.id && asset.type === '模型'))
const asset = computed<DiscoverableAsset | undefined>(() => resource.value ? { ...resource.value, kind: 'resource' } : listing.value?.asset)
const request = computed(() => asset.value && access.latestRequest(asset.value))
const canApply = computed(() => !!asset.value && !resource.value && access.canRequest(asset.value))
const quota = computed(() => resource.value && isConversationModel(resource.value) ? platform.modelQuota(resource.value.id) : undefined)
const isDefault = computed(() => !!quota.value && platform.currentUser.defaultModelId === props.id)
const reason = computed(() => resource.value ? quota.value?.reason || resourceUnavailableReason(resource.value) : '')

const facts = computed(() => {
  if (!asset.value || applying.value) return []
  const category = { label: '模型类型', value: modelCategories[modelCategoryOf(asset.value)].label }
  const item = resource.value
  if (!item) return [category, { label: '申请状态', value: request.value ? assetRequestStatus[request.value.status] : canApply.value ? '可申请' : '暂未开放' }]
  return [
    category,
    { label: '状态', value: item.status },
    { label: '授权来源', value: platform.resourceAccess(item.id).sources.join('、') || '无' },
    { label: '模型标识', value: item.modelIdentifier ?? item.name },
    ...(item.modelProtocol ? [{ label: '接口协议', value: modelProtocols[item.modelProtocol] }] : []),
    ...(quota.value ? [{ label: '本人额度', value: quota.value.summary }] : []),
    ...(isDefault.value ? [{ label: '默认模型', value: '本人默认' }] : []),
  ]
})
const sections = computed<AssetDetailSection[]>(() => {
  if (!asset.value) return []
  if (!isConversationModel(asset.value)) return resource.value || listing.value?.listed
    ? [{ title: '使用方式', description: modelCategories[modelCategoryOf(asset.value)].usage }]
    : []
  if (!resource.value) return listing.value?.listed ? publicResourceSections(asset.value) : []
  const content = ownedResourceSections(asset.value)
  if (!quota.value) return content
  const limits = quota.value.limits.map(limit => [limit.period === 'day' ? '每日' : '每月',
    `${limit.used} / ${limit.limit}`, String(limit.remaining), new Date(limit.resetAt).toLocaleString()])
  const usage = { title: '本人额度与用量', description: '当前用量按输入字符估算 Token。', columns: ['周期', '已用 / 限额', '剩余', '恢复时间'], rows: limits }
  return limits.length ? [usage, ...content] : content
})

watch([() => props.id, () => platform.currentUser.id], ([id]) => {
  open.value = !!id
  applying.value = false
  purpose.value = ''
})
watch(open, active => { if (!active && props.id) emit('close') })
watch(canApply, allowed => { if (!allowed) applying.value = false })

function submit() {
  if (!asset.value || !access.submitRequest(asset.value, purpose.value)) {
    ElMessage.warning('申请未提交，请确认资源仍开放申请并填写用途。')
    return
  }
  applying.value = false
  purpose.value = ''
  ElMessage.success('申请已提交，等待管理员审核。')
}

function setDefaultModel() {
  if (props.id && platform.setDefaultModel(props.id)) ElMessage.success('已设为本人的默认模型')
  else ElMessage.warning('模型当前不可用，请检查授权或额度。')
}
</script>

<template>
  <ResourceEditorDialog v-if="canEdit" v-model="open" type="模型" :resource-id="id" />
  <AssetDialog v-else v-model="open" :title="asset?.name ?? '模型说明'" type="模型"
    :context="applying ? '申请使用' : '模型说明'" :description="asset?.description" :facts="facts">
    <el-form v-if="applying" class="asset-dialog-section" label-position="top" @submit.prevent="submit">
      <el-form-item label="申请用途" required>
        <el-input v-model="purpose" type="textarea" aria-label="申请用途" :rows="4" maxlength="300" show-word-limit placeholder="说明你将用这项资源完成什么工作" />
      </el-form-item>
    </el-form>
    <template v-else-if="asset">
      <el-alert v-if="reason" type="warning" :closable="false" :title="reason" />
      <el-alert v-if="!resource && request?.status === 'rejected' && request.note" type="warning" :closable="false" :title="`未通过原因：${request.note}`" />
      <DetailBlock v-for="section in sections" :key="section.title" :section="section" />
    </template>
    <el-empty v-else description="当前模型不可查看" :image-size="80" />
    <template #footer>
      <template v-if="applying">
        <el-button @click="applying = false">返回</el-button>
        <el-button type="primary" :disabled="!purpose.trim()" @click="submit">提交申请</el-button>
      </template>
      <template v-else>
        <el-button @click="open = false">关闭</el-button>
        <el-button v-if="quota?.allowed && !isDefault" type="primary" @click="setDefaultModel">设为默认</el-button>
        <el-button v-if="canApply" type="primary" @click="applying = true">{{ request?.status === 'rejected' ? '重新申请' : '申请使用' }}</el-button>
      </template>
    </template>
  </AssetDialog>
</template>
