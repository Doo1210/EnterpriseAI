<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import {
  defaultModelCapabilities, modelCapabilityLabels, modelCategories, modelCategoryOf, modelIdentifierIssue,
  type ModelCapability, type ModelCategory,
} from '@/modelConfiguration'
import { organizationUseGrant, type ResourceCardGrant } from '@/resourceCard'
import AssistantCard from './AssistantCard.vue'
import ResourceCardField from './ResourceCardField.vue'

const props = defineProps<{
  name: string
  identifier?: string
  modelCategory?: ModelCategory
  capabilities?: ModelCapability[]
  detail?: RouteLocationRaw
  opensDialog?: boolean
  management?: 'owner' | 'authorized'
  canSetDefault?: boolean
  quotaSummary?: string
  status?: string
  unavailableReason?: string
  authorizedCount?: number
  grant?: ResourceCardGrant
  owned?: boolean
  description?: string
}>()
const emit = defineEmits<{ remove: []; open: []; setDefault: [] }>()
const tags = computed(() => {
  const category = modelCategoryOf(props)
  const capabilities = props.capabilities ?? defaultModelCapabilities(category)
  return capabilities.length ? capabilities.map(capability => modelCapabilityLabels[capability])
    : [modelCategories[category].label]
})
</script>

<template>
  <AssistantCard class="model-card" :name="name" kind="模型" :detail="detail" :opens-dialog="!!detail || opensDialog"
    :grant="management === 'authorized' ? organizationUseGrant : grant" :description="description"
    :unavailable-reason="unavailableReason" :owned="owned"
    :status="status" :authorized-count="authorizedCount" @open="emit('open')">
    <template #subtitle>
      <div class="model-card-subtitle">
        <ResourceCardField v-if="identifier && identifier !== name && !modelIdentifierIssue(identifier)" class="model-card-identifier"
          identifier :text="identifier" :detail="detail" :opens-dialog="opensDialog" @open="emit('open')" />
      </div>
    </template>
    <template v-if="tags.length" #metadata>
      <div class="model-card-details">
        <span class="model-card-tags" :title="tags.join(' · ')">{{ tags.join(' · ') }}</span>
      </div>
    </template>
    <template v-if="$slots.actions" #actions><slot name="actions" /></template>
    <template v-if="management || $slots.more" #more>
      <slot name="more">
        <el-dropdown-item v-if="quotaSummary" disabled>Token 用量 · {{ quotaSummary }}</el-dropdown-item>
        <el-dropdown-item v-if="canSetDefault" @click="emit('setDefault')">设为默认</el-dropdown-item>
        <el-dropdown-item class="danger-action" @click="emit('remove')">
          {{ management === 'owner' ? '删除模型' : '移除模型' }}
        </el-dropdown-item>
      </slot>
    </template>
  </AssistantCard>
</template>

<style scoped>
.model-card-subtitle {
  margin-top: 2px;
  color: var(--text-secondary); font-size: 12px; line-height: 1.5;
}
.model-card-subtitle > span {
  display: block; width: fit-content; max-inline-size: 100%;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.model-card-details { display: flex; align-items: flex-start; min-width: 0; }
.model-card-tags { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
