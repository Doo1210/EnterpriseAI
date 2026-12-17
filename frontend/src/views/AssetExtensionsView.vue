<script setup lang="ts">
import { computed, ref } from 'vue'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { organizationUseGrant } from '@/resourceCard'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import AssistantCard from '@/components/AssistantCard.vue'
import AssetCatalog from '@/components/AssetCatalog.vue'
import PortalEntrySwitch from '@/components/PortalEntrySwitch.vue'
import { mcpDirectoryExtension } from '@/assetAccess'
import { capabilityExtensionLocation, isAssetDiscovery } from '@/resourceNavigation'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { usePlatformStore } from '@/stores/platform'

const management = useResourceManagementStore()
const route = useRoute()
const router = useRouter()
const platform = usePlatformStore()
const access = useAssetAccessStore()
const discover = computed(() => isAssetDiscovery(route.query))
const search = computed({
  get: () => typeof route.query.q === 'string' ? route.query.q : '',
  set: (value: string) => { void router.replace({ query: { ...route.query, q: value || undefined } }) },
})
const myExtensions = computed(() => {
  const term = search.value.trim().toLowerCase()
  return access.extensionDirectory
    .filter(item => `${item.name} ${item.description}`.toLowerCase().includes(term))
})
const confirmingDisable = ref(false)

async function updateEntry(item: { id: string; name: string }, enabled: boolean) {
  if (confirmingDisable.value) return
  if (enabled) {
    access.setExtensionEntryEnabled(item.id, true)
    return
  }

  const memberId = platform.currentUser.id
  const count = access.affectedAssistantCount(item.id)
  const impact = count
    ? `停用后，将从你的 ${count} 个助理及其草稿中移除相关配置。重新开启后需要手动添加。资源和授权不受影响。`
    : '资源库和个人助理配置将隐藏对应菜单。'
  const serviceHint = item.id === mcpDirectoryExtension.id ? '仍可在连接器中查看已获授权的服务。' : ''
  confirmingDisable.value = true
  try {
    await ElMessageBox.confirm(
      impact + serviceHint,
      `停用「${item.name}」入口？`,
      { type: 'warning', confirmButtonText: '确认停用', confirmButtonType: 'danger', cancelButtonText: '取消', autofocus: false },
    )
  } catch {
    return
  } finally {
    confirmingDisable.value = false
  }
  if (platform.currentUser.id === memberId) access.setExtensionEntryEnabled(item.id, false)
}
</script>

<template>
  <AssetCatalog v-model:search="search" type="能力扩展" :discover="discover" search-label="搜索能力扩展" :count="myExtensions.length">
    <template #default="{ paging }">
      <div v-if="myExtensions.length" :ref="paging.bind" class="page-body asset-grid list-scroll">
        <AssistantCard v-for="item in paging.slice(myExtensions)" :key="item.id" compact :name="item.name" :description="item.description"
          kind="能力扩展" :status="item.suspended ? '已停用' : undefined"
          :grant="item.id === mcpDirectoryExtension.id ? undefined : organizationUseGrant"
          :current-version="management.portalCardVersion(item)"
          :detail="item.entryEnabled ? capabilityExtensionLocation(item.id, route.query) : undefined">
          <template #switch>
            <PortalEntrySwitch :disabled="item.suspended" :enabled="item.entryEnabled" :label="`${item.name}入口`" @change="updateEntry(item, $event)" />
          </template>
        </AssistantCard>
      </div>
      <el-empty v-else class="asset-empty" :description="search.trim() ? '没有符合搜索条件的能力扩展' : '暂无可用能力扩展'" :image-size="80" />
    </template>
  </AssetCatalog>
</template>
