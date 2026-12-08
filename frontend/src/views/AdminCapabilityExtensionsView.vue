<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElDescriptions, ElDescriptionsItem, ElDialog } from 'element-plus'
import { Search } from 'lucide-vue-next'
import { useAdminListQuery } from '@/adminListQuery'
import { capabilityExtensionCatalog } from '@/assetAccess'
import AssistantCard from '@/components/AssistantCard.vue'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import PageHeader from '@/components/PageHeader.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import { capabilityExtensionIcons } from '@/resourceNavigation'
import { usePlatformStore } from '@/stores/platform'

const { field } = useAdminListQuery()
const query = field('q')
const platform = usePlatformStore()
const permissionId = ref('')
const permissionOpen = ref(false)
const viewed = ref<(typeof capabilityExtensionCatalog)[number]>()
const filtered = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  return capabilityExtensionCatalog.filter(item => `${item.name} ${item.description}`.toLowerCase().includes(keyword))
})

function openPermissions(id: string) {
  if (!platform.canDistributeResource(id)) return
  permissionId.value = id
  permissionOpen.value = true
}

watch(() => platform.currentUser.id, () => { permissionOpen.value = false; viewed.value = undefined })
</script>

<template>
  <section class="page-surface page-with-control-inset list-page" aria-label="能力扩展">
    <PageHeader title="能力扩展">
      <div class="page-toolbar page-tab-toolbar admin-list-toolbar">
        <el-input v-model="query" class="filter-field admin-list-search" :prefix-icon="Search" aria-label="搜索能力扩展" placeholder="搜索能力扩展" clearable />
      </div>
    </PageHeader>
    <div class="page-body list-column">
      <div v-if="filtered.length" class="admin-resource-grid list-scroll" aria-label="能力扩展目录">
        <AssistantCard v-for="item in filtered" :key="item.id" compact opens-dialog :name="item.name" :description="item.description"
          :icon-component="capabilityExtensionIcons.get(item.id)" :metadata="`已授权 ${platform.capabilityMemberIds(item.id).length} 人`"
          @open="viewed = item">
          <template #actions>
            <AssistantCardAction kind="view" text="查看" label="查看" :name="item.name" @click="viewed = item" />
            <AssistantCardAction v-if="platform.canDistributeResource(item.id)" kind="grant" text="授权" :name="item.name"
              @click="openPermissions(item.id)" />
          </template>
        </AssistantCard>
      </div>
      <el-empty v-else class="list-scroll" description="暂无符合条件的能力扩展" :image-size="80" />
    </div>
    <ResourcePermissionDialog v-model:open="permissionOpen" :resource-id="permissionId" via="admin" />
    <ElDialog :model-value="!!viewed" :title="viewed?.name ?? '能力扩展'" width="min(560px, calc(100vw - 24px))"
      class="organization-dialog" align-center append-to-body
      @update:model-value="(value: boolean) => { if (!value) viewed = undefined }">
      <el-descriptions v-if="viewed" :column="1" border>
        <el-descriptions-item label="用途">{{ viewed.description }}</el-descriptions-item>
        <el-descriptions-item label="默认状态">{{ viewed.defaultEnabled ? '默认启用' : '默认停用' }}</el-descriptions-item>
        <el-descriptions-item label="已授权人数">{{ platform.capabilityMemberIds(viewed.id).length }} 人</el-descriptions-item>
      </el-descriptions>
    </ElDialog>
  </section>
</template>
