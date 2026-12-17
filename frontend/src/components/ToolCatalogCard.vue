<script setup lang="ts">
import { computed } from 'vue'
import { ShieldAlert } from 'lucide-vue-next'
import type { Resource } from '@/stores/platform'
import { activeCapabilityVersion } from '@/stores/organizationAdminData'
import type { ResourceCardInfo } from '@/resourceCard'
import { toolIdentifier } from '@/toolPresentation'
import { resourceUnavailableReason } from '@/resourceAvailability'
import AssistantCard from './AssistantCard.vue'
import ResourceCardField from './ResourceCardField.vue'
import ResourceCardStatus from './ResourceCardStatus.vue'

const props = defineProps<ResourceCardInfo & { tool: Resource; unavailableReason?: string; status?: string }>()
const displayedVersion = computed(() => props.bundle ? undefined : props.currentVersion ?? activeCapabilityVersion(props.tool))
const identifier = computed(() => toolIdentifier(props.tool))
</script>

<template>
  <AssistantCard kind="工具" class="tool-catalog-card" :name="tool.name"
    :description="tool.description || '暂无用途说明'" :unavailable-reason="unavailableReason || resourceUnavailableReason(tool)"
    :status="status || (tool.status === '停用' ? '已停用' : undefined)"
    :bundle="bundle" :current-version="displayedVersion" :metadata="metadata" :grant="grant"
    :authorized-count="authorizedCount" :source-label="sourceLabel">
    <template #subtitle>
      <ResourceCardField class="tool-identifier" identifier :text="identifier" />
    </template>
    <template v-if="$slots.status || tool.risk === '高敏'" #status>
      <slot name="status" />
      <ResourceCardStatus v-if="tool.risk === '高敏'" status="高敏"><ShieldAlert :size="12" aria-hidden="true" /></ResourceCardStatus>
    </template>
    <template v-if="$slots.more" #more><slot name="more" /></template>
    <template v-if="$slots.actions" #actions><slot name="actions" /></template>
  </AssistantCard>
</template>
