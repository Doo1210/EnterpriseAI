<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AssetDetailPage from '@/components/asset-details/AssetDetailPage.vue'
import { useMemberResourceCatalog } from '@/memberResourceCatalog'
import { memberAssetDirectories, memberResourceBreadcrumbs, type MemberAssetKind } from '@/resourceNavigation'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'

const route = useRoute()
const platform = usePlatformStore()
const organization = useOrganizationAdminStore()
const catalog = useMemberResourceCatalog()
const member = computed(() => organization.resourceMemberFor(route.params.memberId))
const kind = computed(() => route.params.kind as MemberAssetKind)
const directory = computed(() => memberAssetDirectories[kind.value])
const isExtension = computed(() => kind.value === 'ontology' || kind.value === 'workflow')
const item = computed(() => member.value && catalog.detailFor(member.value.id, directory.value, String(route.params.id)))
const references = computed(() => {
  const user = member.value
  if (!user || !item.value) return []
  const bindingId = isExtension.value ? `${kind.value}:${item.value.id}` : item.value.id
  return platform.portalReferencesFor(user.id, bindingId, kind.value === 'mcp').map(reference => ({
    ...reference,
    to: reference.target === 'assistant' ? { name: 'admin-member-assistant-detail',
      params: { memberId: user.id, id: reference.id }, query: { ...route.query, memberResourceType: 'assistant',
        memberResourceScope: 'owned', memberResourceSearch: undefined } } : undefined,
  }))
})
</script>

<template>
  <AssetDetailPage v-if="member && item" :key="[member.id, kind, item.id].join(':')" :title="item.name"
    :parent="memberResourceBreadcrumbs(member, kind, route.query)" :directory="directory" :description="item.description"
    :sections="item.sections ?? []" :facts="item.facts ?? []" :references="references" :directory-entry="isExtension" />
  <el-empty v-else description="当前资源不可查看" />
</template>
