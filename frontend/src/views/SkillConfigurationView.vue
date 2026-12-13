<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { packageOrigin } from '@/assetImportDetail'
import PageHeader from '@/components/PageHeader.vue'
import ResourceEditorDialog from '@/components/ResourceEditorDialog.vue'
import { assetDetailLocation, resourceLibraryLocation } from '@/resourceNavigation'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'

const route = useRoute()
const router = useRouter()
const platform = usePlatformStore()
const admin = useOrganizationAdminStore()
const id = computed(() => String(route.params.id))
const skill = computed(() => platform.resources.find(item => item.id === id.value && item.type === '技能'
  && item.scope === 'organization' && platform.canEditResourceConfiguration(item.id)))
const origin = computed(() => admin.isAdmin
  ? packageOrigin(router, route.query.returnTo, platform.businessAssetImports, 'skills', id.value) : undefined)
const back = computed(() => {
  const from = route.query.returnTo
  if (origin.value && typeof from === 'string') return from
  if (route.query.from === 'portal' && skill.value) return assetDetailLocation({ kind: 'resource', id: id.value, type: '技能' }, route.query)
  if (admin.canVisitAdmin('admin-skills')) {
    const query = { q: route.query.q, page: route.query.page }
    return route.query.from === 'detail' ? { name: 'admin-skill-detail', params: { id: id.value }, query } : { name: 'admin-skills', query }
  }
  return resourceLibraryLocation({ ...route.query, type: '技能' }, '技能')
})
</script>

<template>
  <section class="page-surface page-with-control-inset" aria-label="编辑组织技能">
    <PageHeader :title="skill?.name ?? '编辑技能'" :parent="origin ?? { label: '技能', to: back }" />
    <div class="page-body">
      <ResourceEditorDialog v-if="skill" :key="skill.id" :model-value="true" type="技能" inline :resource-id="skill.id"
        @update:model-value="value => { if (!value) router.push(back) }" />
      <el-empty v-else description="该技能不存在或当前账号已无编辑权" :image-size="72" />
    </div>
  </section>
</template>
