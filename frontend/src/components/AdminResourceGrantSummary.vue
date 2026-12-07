<script setup lang="ts">
import { computed } from 'vue'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'

const props = defineProps<{ resourceId: string }>()
const platform = usePlatformStore()
const admin = useOrganizationAdminStore()
const target = computed(() => platform.sharingTarget(props.resourceId))
const ownerId = computed(() => {
  const resource = target.value
  if (resource?.kind === 'assistant') return resource.item.scope === 'organization' ? 'org' : platform.assistantOwner(resource.item)
  if (resource?.kind === 'skill') return resource.item.scope === 'organization' ? 'org' : platform.skillOwner(resource.item)
  return resource?.kind === 'tool' ? undefined : resource?.ownerId
})
const members = computed(() => platform.canDistributeResource(props.resourceId) ? platform.users : admin.visibleMembers)
const owner = computed(() => members.value.find(member => member.id === ownerId.value))
const ownerLabel = computed(() => target.value?.kind === 'tool' ? '平台内置'
  : owner.value ? [owner.value.name, owner.value.department].filter(Boolean).join(' · ')
    : ownerId.value === 'org' ? '企业组织' : '')
const sources = (id: string) => platform.capabilityGrantSources(props.resourceId, id).join('、')
const grantedMembers = computed(() => {
  const resource = target.value
  if (!resource) return []
  const ids = new Set(platform.capabilityMemberIds(props.resourceId, resource.direct))
  return members.value.filter(user => user.id !== ownerId.value && ids.has(user.id))
})
</script>

<template>
  <div class="grant-summary">
    <p v-if="ownerLabel" class="muted">{{ target?.kind === 'model' && target.item.scope !== 'organization' ? '接入人' : '归属' }} · {{ ownerLabel }}</p>
    <details v-if="target?.kind !== 'model' || target.item.scope === 'organization'">
      <summary>获授权成员 · {{ grantedMembers.length }} 人</summary>
      <p v-if="!grantedMembers.length" class="muted">暂无获授权成员</p>
      <ul v-else>
        <li v-for="user in grantedMembers" :key="user.id">
          <strong>{{ user.name }}</strong><span class="muted">{{ sources(user.id) }}</span>
        </li>
      </ul>
    </details>
  </div>
</template>

<style scoped>
.grant-summary { display: grid; gap: 8px; line-height: 1.5; overflow-wrap: anywhere; }
.grant-summary p { margin: 0; font-size: 13px; }
.grant-summary details { padding: 8px 10px; border: 1px solid var(--line); border-radius: var(--radius-surface); }
.grant-summary summary { cursor: pointer; font-weight: 650; }
.grant-summary details > p { margin-block-start: 8px; }
.grant-summary ul { max-height: 160px; overflow: auto; list-style: none; margin: 6px 0 0; padding: 0; }
.grant-summary li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; padding: 4px 0; }
</style>
