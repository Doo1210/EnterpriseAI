<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import AssistantCard from '@/components/AssistantCard.vue'
import AssetCatalog from '@/components/AssetCatalog.vue'
import PortalEntrySwitch from '@/components/PortalEntrySwitch.vue'
import { mcpDirectoryExtension } from '@/assetAccess'
import { assetTypeIcons, capabilityExtensionIcons, capabilityExtensionLocation, isAssetDiscovery } from '@/resourceNavigation'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { usePlatformStore } from '@/stores/platform'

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
  return access.portalExtensions.filter(item => access.hasAccess(item, platform.currentUser.id)
    && `${item.name} ${item.description}`.toLowerCase().includes(term))
    .map(item => ({ ...item, entryEnabled: access.extensionEntryEnabled(item.id) }))
})
const confirmingDisable = ref(false)

async function updateEntry(item: { id: string; name: string }, enabled: boolean) {
  if (confirmingDisable.value) return
  if (enabled) {
    access.setExtensionEntryEnabled(item.id, true)
    return
  }

  const memberId = platform.currentUser.id
  confirmingDisable.value = true
  try {
    await ElMessageBox.confirm(
      item.id === mcpDirectoryExtension.id
        ? '停用后，资源库和个人助理配置会隐藏 MCP 菜单。仍可在连接器中查看已获授权的服务，助理已有的引用会保留。'
        : '停用后，资源库和个人助理配置会隐藏对应菜单。助理已有的引用会保留，调用仍按资源权限校验。',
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
    <div v-if="myExtensions.length" class="page-body asset-grid list-scroll">
      <AssistantCard v-for="item in myExtensions" :key="item.id" compact :name="item.name" :description="item.description"
        :icon-component="capabilityExtensionIcons.get(item.id) ?? assetTypeIcons.get('能力扩展')"
        :detail="item.entryEnabled ? capabilityExtensionLocation(item.id, route.query) : undefined">
        <template #footer-action>
          <PortalEntrySwitch :enabled="item.entryEnabled" :label="`${item.name}入口`" @change="updateEntry(item, $event)" />
        </template>
      </AssistantCard>
    </div>
    <el-empty v-else class="asset-empty" :description="search.trim() ? '没有符合搜索条件的能力扩展' : '暂无可用能力扩展'" :image-size="80">
      <el-button v-if="search.trim()" @click="search = ''">清除搜索</el-button>
    </el-empty>
  </AssetCatalog>
</template>
