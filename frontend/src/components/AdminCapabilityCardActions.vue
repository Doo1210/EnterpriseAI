<script setup lang="ts">
import { computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import type { AdminPlugin } from '@/stores/organizationAdminData'
import { usePlatformStore } from '@/stores/platform'

const props = defineProps<{
  id: string; name: string; bundle?: AdminPlugin; pendingMemberIds?: string[]
}>()
const emit = defineEmits<{ authorize: [] }>()
const platform = usePlatformStore()
const admin = useOrganizationAdminStore()
const pending = computed(() => Boolean(props.pendingMemberIds?.length))
const showPrimary = computed(() => platform.canDistributeResource(props.id)
  && (!pending.value || props.bundle?.capabilityIds.length === 1))
const primaryLabel = computed(() => pending.value ? '升级授权版本' : '管理授权')

async function primaryAction() {
  const { bundle, pendingMemberIds, id, name } = props
  if (!showPrimary.value) return
  if (!pending.value) {
    emit('authorize')
    return
  }
  if (!bundle || !pendingMemberIds?.length) return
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
  <AssistantCardAction v-if="showPrimary" :kind="pending ? 'upgrade' : 'grant'" :text="primaryLabel" :label="primaryLabel" :name="name" @click="primaryAction" />
  <AssistantCardAction v-if="admin.canVisitAdmin('admin-plugins')" kind="bundle"
    :name="name" :to="bundle ? { name: 'admin-plugins', params: { id: bundle.id } } : undefined"
    :disabled-reason="bundle ? undefined : '此实例未关联来源插件'" />
</template>
