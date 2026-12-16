import { demoStorage } from '@/demoStorage'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { applyMemberEdits, grantDirectory, indexGrants, matchesMember, memberValue, type MemberEdits } from '@/grantMembers'
import { memberGrantPermissions, type ResourceGrant } from '@/resourceGovernance'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'
import { makeSampleState } from '@/stores/sample'
import { upgradeSampleAuthorization } from './upgradeSampleAuthorization'

demoStorage.set('ai-worker-platform-prototype-v2', JSON.stringify(makeSampleState()))
setActivePinia(createPinia())
const platform = usePlatformStore()
const admin = useOrganizationAdminStore()
const directory = () => grantDirectory(platform.organizationDepartments, platform.users, platform.organizationGroups)
const first = directory()
assert.equal(first.people.length, platform.users.length)
assert.equal(first.byId.size, platform.users.length)
assert.deepEqual(first.people.map(row => row.id), first.rows.filter(row => row.subject === 'member').map(row => row.id))
const design = 'sample-user-design-1'
const second = 'sample-user-design-2'
const person = first.byId.get(design)!
assert(matchesMember(person, person.login.toUpperCase()))
assert(matchesMember(person, person.name))
assert(matchesMember(person, '产品与交付中心 设计部'))
assert(!matchesMember(person, '质量管理部'))
const skill = 'sample-skill-delivery-permissions'
const grants = platform.resourceAssignments(skill)
const original = JSON.stringify(grants)
const sources = indexGrants(grants, first)
assert.equal(sources.get(design)?.length, 2)
assert.equal(memberValue(design, sources.get(design)!).permission, 'copy')
const edits: MemberEdits = new Map()
edits.set(design, null)
edits.set(second, { permission: 'use' })
edits.set('sample-user-projects-2', { permission: 'copy' })
const revised = applyMemberEdits(grants, first, sources, edits)
assert.equal(JSON.stringify(grants), original)
assert(platform.saveResourceAssignments(skill, revised, 'admin', { expectedGrants: original }))
assert(!platform.resourceAccess(skill, design).hasUsePermission)
assert(platform.resourceAccess(skill, second).hasUsePermission)
assert(!platform.resourceAccess(skill, second).hasCopyPermission)
assert(platform.resourceAccess(skill, 'sample-user-projects-2').hasCopyPermission)
assert(platform.resourceAccess(skill, 'sample-user-design-3').hasCopyPermission)
assert(!platform.saveResourceAssignments(skill, [], 'admin', { expectedGrants: original }))

const one = 'sample-user-hr-1'
const two = 'sample-user-hr-2'
const group = { name: '跨部门联合核对', description: '', memberIds: [one, two, second], enabled: true }
const groupId = admin.saveGroup(group)!
assert(groupId)
assert(admin.saveDepartment({ name: '人力组织更新', parentId: 'department-corporate' }, 'department-hr'))
const updated = directory()
assert.equal(updated.byId.get(one)?.department, '人力组织更新')
assert.deepEqual(updated.scopes.get('group:' + groupId), group.memberIds)
const scope = { subject: 'group', id: groupId } as const
const additions: MemberEdits = new Map()
additions.set(one, { permission: 'use', scope })
additions.set(two, { permission: 'copy', scope })
const added = applyMemberEdits(revised, updated, indexGrants(revised, updated), additions)
const addedScope = added.find(g => g.id === groupId)!
assert.deepEqual(memberGrantPermissions(addedScope, second), [], 'Do not grant twice to an already authorized person')
assert(platform.saveResourceAssignments(skill, added, 'admin'))
assert(!platform.resourceAccess(skill, one).hasCopyPermission)
assert(platform.resourceAccess(skill, two).hasCopyPermission)
assert(admin.saveGroup({ ...group, enabled: false }, groupId))
assert(!indexGrants(added, directory()).has(one))
assert(!platform.resourceAccess(skill, one).hasUsePermission)
assert(admin.saveGroup({ ...group, memberIds: [one, two, 'zhou'] }, groupId))
assert(platform.resourceAccess(skill, 'zhou').hasUsePermission)

const tool = 'tool-file-read'
upgradeSampleAuthorization(platform, tool)
const all = platform.resourceAssignments(tool)
assert(all.some(g => g.subject === 'everyone'))
const except = applyMemberEdits(all, updated, indexGrants(all, updated), new Map([[one, null]]))
assert(platform.saveResourceAssignments(tool, except, 'admin'))
assert(!platform.resourceAccess(tool, one).hasUsePermission)
assert(platform.resourceAccess(tool, two).hasUsePermission)
assert(!platform.saveResourceAssignments(tool, [{ subject: 'everyone', id: '*', permission: 'use',
  everyonePolicy: { permissions: ['use'], members: [{ id: one, permissions: ['copy'] }] } }], 'admin'))

const department: ResourceGrant = { subject: 'department', id: 'department-corporate', permission: 'use', quota: 500, period: 'day' }
const limited = applyMemberEdits([department], updated, indexGrants([department], updated),
  new Map([[one, { permission: 'use', quota: 200, period: 'month' }]]))
const limitedSources = indexGrants(limited, updated)
assert.equal(memberValue(one, limitedSources.get(one)!).quota, 200)
assert.equal(memberValue(two, limitedSources.get(two)!).quota, 500)
assert.equal(limitedSources.get(one)?.length, 1)

await nextTick()
setActivePinia(createPinia())
const restored = usePlatformStore()
assert(!restored.resourceAccess(tool, one).hasUsePermission)
assert(restored.resourceAccess(tool, two).hasUsePermission)
assert(!restored.resourceAccess(skill, design).hasUsePermission)
assert(restored.resourceAccess(skill, two).hasCopyPermission)

// The picker saves the selected people and their sources, even for a whole-group selection.
const groups = useOrganizationAdminStore()
const roster = { name: '联合验收', description: '', memberIds: [one, two, second], enabled: true }
const joint = groups.saveGroup(roster)!
const review = groups.saveGroup({ ...roster, name: '联合复核' })!
const snapshot = grantDirectory(restored.organizationDepartments, restored.users, restored.organizationGroups)
const sample = 'sample-skill-delivery-permissions'
assert(restored.saveResourceAssignments(sample, [], 'admin'))
const selected: MemberEdits = new Map([
  [one, { permission: 'copy', sourceGroupIds: [joint] }],
  [two, { permission: 'use', sourceGroupIds: [joint, review] }],
])
const snapshotGrants = applyMemberEdits([], snapshot, new Map(), selected)
assert(restored.saveResourceAssignments(sample, [...snapshotGrants,
  { subject: 'department', id: 'department-hr', permission: 'use' },
  { subject: 'member', id: second, permission: 'copy' },
], 'admin'))
assert(groups.saveGroup({ ...roster, memberIds: [two, 'zhou'] }, joint))
assert(restored.resourceAccess(sample, one).hasCopyPermission)
assert(!restored.resourceAccess(sample, 'zhou').hasUsePermission)
assert.deepEqual(restored.groupActionImpact(joint).map(person => person.effect).sort(), ['kept', 'lower'])
restored.setCurrentUser('song')
assert(!restored.applyGroupAction(joint, 'disable', 'revoke'))
assert.deepEqual(restored.groupActionImpact(joint), [])
restored.setCurrentUser('lin')
assert(restored.applyGroupAction(joint, 'disable', 'keep'))
assert(restored.resourceAccess(sample, one).hasCopyPermission)
assert(!restored.saveResourceAssignments(sample, [...restored.resourceAssignments(sample),
  { subject: 'member', id: 'zhou', permission: 'use', sourceGroupIds: [joint] }], 'admin'))
assert(restored.applyGroupAction(joint, 'delete', 'revoke'))
assert(!restored.resourceAccess(sample, one).hasCopyPermission && restored.resourceAccess(sample, one).hasUsePermission)
assert(restored.resourceAccess(sample, second).hasCopyPermission)
assert(restored.capabilityGrantSources(sample, two).includes('分组 · 联合复核'))
assert(restored.applyGroupAction(review, 'delete', 'keep'))
assert(restored.capabilityGrantSources(sample, two).includes('直接分配'))
assert(!restored.resourceAssignments(sample).some(grant => grant.sourceGroupIds))
const operations = 'sample-group-operations'
const assistant = 'sample-assistant-delivery-permissions'
const current = groups.userGroups.find(item => item.id === operations)!
const disabled = { ...current, description: '已完成', enabled: false, memberIds: [one] }
const prior = JSON.stringify([current, restored.resourceAssignments(assistant)])
assert.equal(groups.saveGroup({ ...disabled, memberIds: ['missing-account'] }, operations, 'revoke'), undefined)
assert.equal(JSON.stringify([current, restored.resourceAssignments(assistant)]), prior)
assert(groups.saveGroup(disabled, operations, 'revoke'))
assert(!current.enabled)
assert.equal(current.description, disabled.description)
assert.deepEqual(current.memberIds, [one])
assert(!restored.capabilityMemberIds(assistant).includes('sample-user-projects-2'))
assert(groups.saveGroup({ ...groups.userGroups.find(item => item.id === operations)!, enabled: true }, operations))
assert(!restored.capabilityMemberIds(assistant).includes('sample-user-projects-2'))
console.log('Grant member checks passed for organization order, overlapping access, individual exceptions, groups, limits and snapshot restoration.')
