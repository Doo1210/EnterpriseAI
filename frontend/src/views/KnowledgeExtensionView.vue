<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { capabilityExtensionDirectories } from '@/assetAccess'
import { usePlatformStore } from '@/stores/platform'
import AssistantCard from '@/components/AssistantCard.vue'
import AssetCatalog from '@/components/AssetCatalog.vue'
import { assetDetailLocation, capabilityExtensionIcons, isAssetDiscovery } from '@/resourceNavigation'
import { useAssetAccessStore } from '@/stores/assetAccess'

const route = useRoute()
const router = useRouter()
const access = useAssetAccessStore()
const platform = usePlatformStore()
const extension = computed(() => capabilityExtensionDirectories.find(item => item.id === route.params.id
  && access.canOpenExtension(item.id)))
const discover = computed(() => isAssetDiscovery(route.query))
const search = computed({
  get: () => typeof route.query.q === 'string' ? route.query.q : '',
  set: (value: string) => { void router.replace({ query: { ...route.query, q: value || undefined } }) },
})
const visible = computed(() => {
  if (!extension.value) return []
  return platform.extensionDirectoryItems(extension.value.id, search.value, discover.value, platform.currentUser.id)
})
</script>

<template>
  <AssetCatalog v-if="extension" v-model:search="search" type="能力扩展" :title="extension.directoryName" :discover="discover"
    :search-label="`搜索${extension.directoryName}`" :count="visible.length" custom-discovery>
    <template #default="{ paging }">
      <div v-if="visible.length" :ref="paging.bind" class="page-body asset-grid list-scroll">
        <AssistantCard v-for="item in paging.slice(visible)" :key="item.id" compact :name="item.name" :description="item.description"
          :icon-component="capabilityExtensionIcons.get(extension.id)" :metadata="item.summary"
          :detail="assetDetailLocation({ kind: extension.id, id: item.id }, route.query)" />
      </div>
      <el-empty v-else class="asset-empty" :description="`没有符合搜索条件的${extension.directoryName}`" :image-size="80" />
    </template>
  </AssetCatalog>
</template>
