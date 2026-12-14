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
  ownerLabel?: string
  status?: string
  unavailableReason?: string
  authorizedCount?: number
  grant?: ResourceCardGrant
  description?: string
  supervision?: { owner: string; usage: { count: number; tokens: number } }
}>()
const emit = defineEmits<{ remove: []; open: [] }>()
const tags = computed(() => {
  const category = modelCategoryOf(props)
  const capabilities = props.capabilities ?? defaultModelCapabilities(category)
  return capabilities.length ? capabilities.map(capability => modelCapabilityLabels[capability])
    : [modelCategories[category].label.replace(/模型$/, '')]
})
const usageSummary = computed(() => {
  const usage = props.supervision?.usage
  return usage ? `${usage.count} 次 · ${usage.tokens.toLocaleString()} Token` : undefined
})
</script>

<template>
  <AssistantCard class="model-card" :name="name" kind="模型" :owner-label="management === 'owner' ? '本人接入' : ownerLabel" :detail="detail" :opens-dialog="!!detail || opensDialog"
    :grant="management === 'authorized' ? organizationUseGrant : grant" :description="description"
    :unavailable-reason="unavailableReason"
    :status="status" :authorized-count="authorizedCount" @open="emit('open')">
    <template #subtitle>
      <div class="model-card-subtitle">
        <span v-if="supervision" :title="`接入人 ${supervision.owner}`">接入人 {{ supervision.owner }}</span>
        <ResourceCardField v-else-if="identifier && !modelIdentifierIssue(identifier)" class="model-card-identifier"
          identifier :text="identifier" :detail="detail" :opens-dialog="opensDialog" @open="emit('open')" />
      </div>
    </template>
    <template v-if="usageSummary" #content><div class="model-card-usage">{{ usageSummary }}</div></template>
    <template v-if="tags.length" #metadata>
      <div class="model-card-details">
        <span class="model-card-tags" :title="tags.join(' · ')">{{ tags.join(' · ') }}</span>
      </div>
    </template>
    <template v-if="$slots.actions" #actions><slot name="actions" /></template>
    <template v-if="management || $slots.more" #more>
      <slot name="more">
        <el-dropdown-item @click="emit('remove')">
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
.model-card-usage { color: var(--text-secondary); font-size: 13px; }
.model-card-details { display: flex; align-items: flex-start; min-width: 0; }
.model-card-tags { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
