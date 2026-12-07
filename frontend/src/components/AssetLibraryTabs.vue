<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { AssetType } from '@/assetAccess'
import { assetCatalogTab, assetCatalogTabs } from '@/resourceNavigation'
import FilterTabs from './FilterTabs.vue'

const props = defineProps<{ type: AssetType }>()
const route = useRoute()
const router = useRouter()
const options = computed(() => assetCatalogTabs(props.type))
const selection = computed({
  get: () => assetCatalogTab(props.type, route.query),
  set: (value) => { void router.push({ query: { ...route.query, scope: undefined, tab: value || undefined } }) },
})
</script>

<template>
  <FilterTabs v-if="options.length" v-model="selection" label="资源目录页签" :options="options" />
</template>
