<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { capabilityExtensionDirectories } from '@/assetAccess'
import { knowledgeDirectoryAssets } from '@/assetDetailContent'
import AssistantCard from '@/components/AssistantCard.vue'
import AssetCatalog from '@/components/AssetCatalog.vue'
import { assetDetailLocation, capabilityExtensionIcons, isAssetDiscovery } from '@/resourceNavigation'
import { useAssetAccessStore } from '@/stores/assetAccess'

const route = useRoute()
const router = useRouter()
const access = useAssetAccessStore()
const extension = computed(() => capabilityExtensionDirectories.find(item => item.id === route.params.id
  && access.canOpenExtension(item.id)))
const discover = computed(() => isAssetDiscovery(route.query))
const search = computed({
  get: () => typeof route.query.q === 'string' ? route.query.q : '',
  set: (value: string) => { void router.replace({ query: { ...route.query, q: value || undefined } }) },
})
const visible = computed(() => {
  if (!extension.value) return []
  const term = search.value.trim().toLowerCase()
  const kind = extension.value.id
  return knowledgeDirectoryAssets[kind].filter(item => {
    if (!!item.discover !== discover.value) return false
    if (!term) return true
    const values = [...item.overview, ...item.sections].flatMap(section => [
      section.description, ...(section.rows ?? []).flat(), ...(section.steps ?? []),
      ...(section.entries ?? []).flatMap(entry => [entry.title, entry.text, entry.meta]),
    ])
    return [item.name, item.description, ...values].join(' ').toLowerCase().includes(term)
  }).map(item => {
    if (item.discover) return { ...item, summary: '目录模板' }
    if (kind === 'workflow') {
      const steps = item.sections.find(section => section.title === '流程步骤')?.rows?.length ?? 0
      return { ...item, summary: `${steps} 个步骤` }
    }
    const objects = item.sections.find(section => section.title === '对象类型')?.rows?.length ?? 0
    const relations = item.sections.find(section => section.title === '关联关系')?.rows?.length ?? 0
    return { ...item, summary: `${objects} 类对象 · ${relations} 种关系` }
  })
})
</script>

<template>
  <AssetCatalog v-if="extension" v-model:search="search" type="能力扩展" :title="extension.directoryName" :discover="discover"
    :search-label="`搜索${extension.directoryName}`" :count="visible.length" custom-discovery>
    <div v-if="visible.length" class="page-body asset-grid list-scroll">
      <AssistantCard v-for="item in visible" :key="item.id" compact :name="item.name" :description="item.description"
        :icon-component="capabilityExtensionIcons.get(extension.id)" :metadata="item.summary"
        :detail="assetDetailLocation({ kind: extension.id, id: item.id }, route.query)" />
    </div>
    <el-empty v-else class="asset-empty" :description="`没有符合搜索条件的${extension.directoryName}`" :image-size="80">
      <el-button @click="search = ''">清除搜索</el-button>
    </el-empty>
  </AssetCatalog>
</template>
