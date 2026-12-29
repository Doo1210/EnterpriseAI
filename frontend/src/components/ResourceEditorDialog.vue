<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import AssetDialog from './AssetDialog.vue'
import ModelAccessDialog from './ModelAccessDialog.vue'
import { resourceUnavailableReason } from '@/resourceAvailability'
import { usePlatformStore, type Resource } from '@/stores/platform'
const props = defineProps<{ type: Resource['type']; resourceId?: string }>()
const emit = defineEmits<{ saved: [resource: Resource, created: boolean, modelIds?: string[]] }>()
const open = defineModel<boolean>({ required: true })
const platform = usePlatformStore()
const statuses: Resource['status'][] = ['可用', '未连接', '停用']
const resourceType = computed(() => props.type)
const resourceId = ref<string>()
const name = ref('')
const description = ref('')
const resourceStatus = ref<Resource['status']>('可用')
const recipientIds = ref<string[]>([])
const recipients = computed(() => platform.users.filter(user => user.id !== platform.currentUser.id && user.status !== 'disabled'))
const selectedResource = computed(() => platform.resources.find(item => item.id === resourceId.value
  && item.type === props.type && item.type !== '技能' && platform.resourceAccess(item.id).canEdit))
const title = computed(() => formatTypeLabel(resourceId.value ? '编辑' : '添加', props.type))
const inputNameLabel = computed(() => formatTypeLabel('', props.type, '名称'))
const saveLabel = computed(() => formatTypeLabel('保存', props.type))
const reason = computed(() => resourceUnavailableReason(selectedResource.value))
const displayName = computed(() => name.value.trim())

watch([open, () => props.resourceId, resourceType], ([active, id]) => {
  if (!active || props.type === '模型') return
  resourceId.value = id
  const item = selectedResource.value
  if (props.type === '技能' || (id && !item)) {
    open.value = false
    return
  }
  name.value = item?.name ?? ''
  description.value = item?.description ?? ''
  resourceStatus.value = item?.status ?? '可用'
  recipientIds.value = item?.allowedUserIds.filter(memberId => recipients.value.some(user => user.id === memberId)) ?? []
}, { immediate: true })
watch(() => platform.currentUser.id, () => { open.value = false })
watch(() => selectedResource.value?.id, (current, previous) => {
  if (previous && !current && resourceId.value === previous) open.value = false
})
function formatTypeLabel(prefix: string, type: Resource['type'], suffix = '') {
  return `${prefix}${type}${suffix}`
}

function save() {
  if (!displayName.value) return
  const created = !resourceId.value
  const item = platform.savePersonalResource({
    name: displayName.value,
    description: description.value,
    type: props.type,
    status: resourceStatus.value,
    allowedUserIds: recipientIds.value,
  }, resourceId.value)
  if (!item) {
    ElMessage.error(`无法保存${props.type}，请检查最新归属权限和配置条件。`)
    return
  }
  resourceId.value = item.id
  emit('saved', item, created)
  open.value = false
  ElMessage.success(created ? '已添加' + props.type : props.type + '已更新')
}
</script>

<template>
  <ModelAccessDialog v-if="resourceType === '模型'" v-model="open" :model-id="props.resourceId"
    @saved="(item, created, ids) => emit('saved', item, created, ids)" />
  <AssetDialog v-else v-model="open" :type="resourceType" :title="title" :before-close="done => done()">
    <p v-if="selectedResource && reason" class="resource-unavailable">{{ reason }}</p>
    <el-form label-position="top" @submit.prevent="save">
      <el-form-item :label="inputNameLabel" required><el-input v-model="name" maxlength="60" :aria-label="inputNameLabel" :placeholder="formatTypeLabel('输入', resourceType, '名称')" /></el-form-item>
      <div v-if="resourceType !== '知识'">
        <el-form-item label="状态"><el-select v-model="resourceStatus" aria-label="状态" :disabled="selectedResource?.statusBeforeSuspension !== undefined"><el-option v-for="status in statuses" :key="status" :value="status" :label="status" /></el-select></el-form-item>
      </div>
      <el-form-item label="用途说明"><el-input v-model="description" type="textarea" :rows="4" maxlength="400" :placeholder="formatTypeLabel('说明该', resourceType, '的适用场景')" /></el-form-item>
      <el-form-item v-if="resourceType === '可调用服务'" label="共享成员">
        <el-select v-model="recipientIds" aria-label="共享成员" multiple filterable clearable placeholder="选择共享对象">
          <el-option v-for="user in recipients" :key="user.id" :value="user.id" :label="user.name + ' · ' + user.department" />
        </el-select>
        <p class="resource-sharing-hint muted">共享后，成员可在「资源」中查看并绑定到自己的助理。移除成员并保存即可收回。</p>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="open = false">取消</el-button>
      <el-button type="primary" :disabled="!displayName" @click="save">{{ saveLabel }}</el-button>
    </template>
  </AssetDialog>
</template>

<style scoped>
.resource-sharing-hint { margin: 6px 0 0; line-height: 1.5; font-size: 12px; }
.resource-unavailable { margin: 0; padding: 8px 10px; border-radius: 6px; background: #fff7e8; color: #815218; }
</style>
