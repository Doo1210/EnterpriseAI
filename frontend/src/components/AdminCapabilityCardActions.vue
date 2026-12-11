<script setup lang="ts">
import { computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import type { AdminPlugin } from '@/stores/organizationAdminData'
import { usePlatformStore } from '@/stores/platform'

const props = defineProps<{
  id: string; name: string; bundle?: AdminPlugin; canAuthorize: boolean; pendingMemberIds?: string[]
}>()
const emit = defineEmits<{ authorize: []; view: [] }>()
const platform = usePlatformStore()
const admin = useOrganizationAdminStore()
const bundleLocation = computed(() => props.bundle && admin.canVisitAdmin('admin-plugins')
  ? { name: 'admin-plugins', params: { id: props.bundle.id } } : undefined)
const canUpgrade = computed(() => props.bundle?.capabilityIds.length === 1 && Boolean(props.pendingMemberIds?.length)
  && platform.canDistributeResource(props.id))
const primaryLabel = computed(() => canUpgrade.value ? '升级授权版本' : '授权')

async function primaryAction() {
  const { bundle, pendingMemberIds, id, name } = props
  if (!bundle || !pendingMemberIds?.length || !canUpgrade.value) {
    emit('authorize')
    return
  }
  if (!bundle.enabled || bundle.loadStatus !== '已加载' || bundle.pendingInstallation) {
    ElMessage.warning('请先确认组织侧 Bundle 已安装。')
    return
  }
  const version = bundle.version
  const memberIds = [...pendingMemberIds]
  try {
    await ElMessageBox.confirm(`将「${name}」全部 ${memberIds.length} 位已授权成员的授权版本统一更新至 v${version}。`, '升级授权版本', {
      type: 'warning', confirmButtonText: '确认升级', cancelButtonText: '取消',
    })
  } catch { return }
  if (platform.upgradeBundleAuthorization(id, bundle.id, version, memberIds)) {
    ElMessage.success(`授权版本已更新至 v${version}`)
  } else {
    ElMessage.warning('无法升级授权版本，请核对当前版本和有效授权后重试。')
  }
}
</script>

<template>
  <AssistantCardAction v-if="canAuthorize" kind="grant" :text="primaryLabel" :label="primaryLabel" :name="name" @click="primaryAction" />
  <AssistantCardAction kind="view" label="查看" :name="name" :to="bundleLocation" @click="!bundleLocation && emit('view')" />
</template>
