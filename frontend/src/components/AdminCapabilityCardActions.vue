<script setup lang="ts">
import { computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import type { RouteLocationRaw } from 'vue-router'
import type { AdminPlugin } from '@/stores/organizationAdminData'
import { usePlatformStore } from '@/stores/platform'

const props = defineProps<{
  id: string; name: string; bundle?: AdminPlugin; canAuthorize: boolean; pendingMemberIds?: string[]; bundleLocation?: RouteLocationRaw
}>()
const emit = defineEmits<{ authorize: []; view: [] }>()
const platform = usePlatformStore()
const pending = computed(() => Boolean(props.pendingMemberIds?.length))
const canUpgrade = computed(() => props.bundle?.capabilityIds.length === 1 && pending.value
  && platform.canDistributeResource(props.id))
const showPrimary = computed(() => pending.value ? canUpgrade.value : props.canAuthorize)
const primaryLabel = computed(() => pending.value ? '升级授权版本' : '管理授权')

async function primaryAction() {
  const { bundle, pendingMemberIds, id, name } = props
  if (!pending.value) {
    if (props.canAuthorize) emit('authorize')
    return
  }
  if (!bundle || !pendingMemberIds?.length || !canUpgrade.value) return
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
  <slot :has-primary="showPrimary">
    <AssistantCardAction v-if="showPrimary || bundleLocation" kind="view" label="查看" text="查看" :secondary="showPrimary" :name="name" @click="emit('view')" />
  </slot>
  <AssistantCardAction v-if="bundleLocation" kind="bundle" :name="name" :to="bundleLocation" />
</template>
