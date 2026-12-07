import { computed, ref, type ComputedRef } from 'vue'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'

const grantedScope = { value: 'granted', label: '获授权资源' } as const
export const resourceUserScopes = [
  { value: 'all', label: '全部' },
  { value: 'owned', label: '名下资源' },
  grantedScope,
] as const
export const toolUserScopes = [grantedScope, { value: 'ungranted', label: '未授权资源' }] as const

type ScopeOptions = typeof resourceUserScopes | typeof toolUserScopes
type UserScope = ScopeOptions[number]['value']

interface ResourceRelation {
  id: string
  ownerId?: string
  allowedUserIds?: readonly string[]
}

export function useResourceUserView(supported: ComputedRef<boolean>, options: ComputedRef<ScopeOptions> = computed(() => resourceUserScopes)) {
  const organization = useOrganizationAdminStore()
  const platform = usePlatformStore()
  const available = computed(() => supported.value && organization.visibleMembers.length > 0)
  const expanded = ref(false)
  const active = computed(() => available.value && expanded.value)
  const memberId = ref('')
  const selectedMember = computed(() => active.value
    ? organization.visibleMembers.find(member => member.id === memberId.value)
    : undefined)
  const scope = ref<UserScope>(options.value[0].value)

  function selectMember(id: string) {
    if (!active.value || (id && !organization.visibleMembers.some(member => member.id === id))) return
    memberId.value = id
    if (!id) scope.value = options.value[0].value
  }

  function close() {
    expanded.value = false
    memberId.value = ''
    scope.value = options.value[0].value
  }

  function toggle() {
    if (active.value) close()
    else if (available.value) expanded.value = true
  }

  function matches(resource: ResourceRelation, relation: 'owned' | 'granted' | 'both' = 'both') {
    const member = selectedMember.value
    if (!member) return true

    const owned = relation !== 'granted' && resource.ownerId === member.id
    if (scope.value === 'owned') return owned
    if (owned) return scope.value === 'all'
    const granted = relation !== 'owned' && platform.capabilityMemberIds(resource.id, resource.allowedUserIds).includes(member.id)
    return scope.value === 'ungranted' ? !granted : granted
  }

  return { available, active, selectedMember, scope, selectMember, close, toggle, matches }
}
