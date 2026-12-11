<script setup lang="ts">
import { computed } from 'vue'
import { Cpu } from 'lucide-vue-next'
import type { RouteLocationRaw } from 'vue-router'
import {
  defaultModelCapabilities, modelCapabilityLabels, modelCategories, modelCategoryOf, modelIdentifierIssue,
  type ModelCapability, type ModelCategory,
} from '@/modelConfiguration'
import AssistantCard from './AssistantCard.vue'

const props = defineProps<{
  name: string
  identifier?: string
  modelCategory?: ModelCategory
  capabilities?: ModelCapability[]
  detail?: RouteLocationRaw
  opensDialog?: boolean
  management?: 'owner' | 'authorized'
  status?: string
  unavailableReason?: string
  authorizedCount?: number
  authorizationOnRight?: boolean
  supervision?: { owner: string; usage: { count: number; tokens: number } }
}>()
const emit = defineEmits<{ edit: []; remove: []; open: [] }>()
const tags = computed(() => {
  const category = modelCategoryOf(props)
  return props.supervision ? [modelCategories[category].label]
    : (props.capabilities ?? defaultModelCapabilities(category)).map(capability => modelCapabilityLabels[capability])
})
const organizationGrant = { authorizationLabel: '企业组织 授权', permissions: [] }
const usageSummary = computed(() => {
  const usage = props.supervision?.usage
  return usage ? `${usage.count} 次 · ${usage.tokens.toLocaleString()} Token` : undefined
})
const footerMetadata = computed(() => {
  if (props.authorizationOnRight) return usageSummary.value
  return props.authorizedCount === undefined ? undefined : `已授权 ${props.authorizedCount} 人`
})
</script>

<template>
  <AssistantCard class="model-card" :name="name" :icon-component="Cpu" :detail="detail" :opens-dialog="!!detail || opensDialog"
    :grant="management === 'authorized' ? organizationGrant : undefined"
    :unavailable-reason="unavailableReason"
    :authorization-on-right="authorizationOnRight" :authorized-count="authorizationOnRight ? authorizedCount : undefined"
    :metadata="footerMetadata" @open="emit('open')">
    <template #subtitle>
      <div class="model-card-subtitle">
        <span v-if="supervision" :title="`接入人 ${supervision.owner}`">接入人 {{ supervision.owner }}</span>
        <code v-else-if="identifier && !modelIdentifierIssue(identifier)" class="model-card-identifier" tabindex="0" :title="identifier">{{ identifier }}</code>
      </div>
    </template>
    <template #content>
      <div class="model-card-summary">
        <div class="model-card-details" :class="{ 'model-card-capabilities': !supervision }">
          <span>{{ supervision ? '类型：' : '能力：' }}</span>
          <ul v-if="tags.length" class="model-card-tags" :aria-label="supervision ? '模型类型' : '模型能力'">
            <li v-for="tag in tags" :key="tag">{{ tag }}</li>
          </ul>
          <span v-else>未登记</span>
        </div>
        <div v-if="(!authorizationOnRight && usageSummary) || status" class="model-card-notes">
          <span v-if="!authorizationOnRight && usageSummary">{{ usageSummary }}</span>
          <span v-if="status">{{ status }}</span>
        </div>
      </div>
    </template>
    <template v-if="$slots.actions" #actions><slot name="actions" /></template>
    <template v-if="management || $slots.more" #more>
      <slot name="more">
        <el-dropdown-item v-if="management === 'owner'" @click="emit('edit')">编辑</el-dropdown-item>
        <el-dropdown-item :divided="management === 'owner'" @click="emit('remove')">
          {{ management === 'owner' ? '删除模型' : '移除模型' }}
        </el-dropdown-item>
      </slot>
    </template>
  </AssistantCard>
</template>

<style scoped>
.model-card-subtitle {
  min-block-size: 1.5em; margin-top: 2px;
  color: var(--text-secondary); font-size: 12px; line-height: 1.5;
}
.model-card-subtitle > * {
  position: relative; z-index: 1; display: block; width: fit-content; max-inline-size: 100%;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.model-card-identifier:focus-visible { white-space: normal; overflow-wrap: anywhere; }
.model-card-summary {
  display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 3px 10px;
  margin-top: 8px; color: var(--text-secondary); font-size: 13px; line-height: 1.5;
}
.model-card-details, .model-card-tags {
  display: flex; align-items: center; min-width: 0; gap: 5px;
}
.model-card-details > span { flex: none; }
.model-card-tags { flex-wrap: wrap; margin: 0; padding: 0; list-style: none; }
.model-card-tags li {
  padding: 2px 7px; border-radius: var(--radius-pill); background: var(--surface-muted);
  font-size: 12px; line-height: 1.5;
}
.model-card-capabilities { font-size: 15px; }
.model-card-capabilities > span:first-child { font-weight: 600; }
.model-card-capabilities .model-card-tags li { font-size: 14px; white-space: nowrap; }
.model-card-notes { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 3px 8px; margin-inline-start: auto; font-size: 12px; }
</style>
