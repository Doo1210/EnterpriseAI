import { managedPermissionLevel, memberGrantPermissions, type ResourceGrant } from './resourceGovernance'
import type { OrganizationGroup } from './stores/organizationAdminData'

export type GroupAction = 'disable' | 'delete'
export type GroupDecision = 'keep' | 'revoke'

export function groupGrant(grant: ResourceGrant, groupId: string) {
  return grant.subject === 'group' ? grant.id === groupId : grant.sourceGroupIds?.includes(groupId)
}

// Remove only this source. A retained grant stays traceable until the group is deleted.
export function changeGroupGrants(grants: ResourceGrant[], group: OrganizationGroup, action: GroupAction, decision: GroupDecision) {
  const next: ResourceGrant[] = []
  const affected = new Set<string>()
  for (const grant of grants) {
    if (!groupGrant(grant, group.id)) {
      next.push(grant)
      continue
    }
    if (grant.subject === 'group') {
      // Earlier prototypes granted to the live group. Freeze the effective recipients before detaching it.
      if (group.enabled) {
        for (const id of group.memberIds) {
          const [permission] = memberGrantPermissions(grant, id)
          if (!permission) continue
          affected.add(id)
          if (decision === 'revoke') continue
          const personal: ResourceGrant = { subject: 'member', id, permission }
          if (action === 'disable') personal.sourceGroupIds = [group.id]
          if (grant.quota) Object.assign(personal, { quota: grant.quota, period: grant.period })
          next.push(personal)
        }
      }
      continue
    }
    affected.add(grant.id)
    if (decision === 'keep') {
      if (action === 'disable') next.push(grant)
      else {
        const personal = { ...grant }
        delete personal.sourceGroupIds
        next.push(personal)
      }
    } else {
      const remaining = grant.sourceGroupIds!.filter(id => id !== group.id)
      if (remaining.length) next.push({ ...grant, sourceGroupIds: remaining })
    }
  }
  // An old whole-group grant can overlap a separate personal grant for the same user.
  const members = new Map<string, ResourceGrant>()
  const result = next.filter(grant => {
    if (grant.subject !== 'member') return true
    const existing = members.get(grant.id)
    if (!existing) {
      members.set(grant.id, grant)
      return true
    }
    const permission = managedPermissionLevel([existing.permission, grant.permission])!
    const merged = { ...existing, permission }
    if (!existing.sourceGroupIds || !grant.sourceGroupIds) delete merged.sourceGroupIds
    else merged.sourceGroupIds = [...new Set([...existing.sourceGroupIds, ...grant.sourceGroupIds])]
    members.set(grant.id, merged)
    return false
  })
  return { affected, grants: result.map(grant => grant.subject === 'member' ? members.get(grant.id)! : grant) }
}
