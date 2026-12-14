import type { MemberGrantPolicy, ResourceGrant } from '@/resourceGovernance'
import type { PlatformState } from './platform'

type SampleState = Pick<PlatformState, 'users' | 'organizationDepartments' | 'organizationGroups' | 'assistants' | 'resources' | 'resourcePermissionSampleVersion'>

export function addResourcePermissionSamples(state: SampleState) {
  if (state.resourcePermissionSampleVersion >= 1) return false
  const users = new Set(state.users.map(user => user.id))
  const groups = [
    { id: 'sample-group-acceptance', name: '项目验收员组', description: '产品研发、项目交付和质量管理部门的验收人员', enabled: true, memberIds: ['sample-user-product-3', 'sample-user-projects-2', 'sample-user-quality-2'] },
    { id: 'sample-group-documentation', name: '部门资料员组', description: '各部门负责资料整理和归档的人员', enabled: true, memberIds: ['sample-user-admin-services-2', 'sample-user-corporate-2', 'sample-user-projects-3', 'sample-user-delivery-2'] },
    { id: 'sample-group-release', name: '交付协作组', description: '产品、项目和客户服务协作', enabled: true, memberIds: ['sample-user-product-1', 'sample-user-projects-1', 'zhou'] },
    { id: 'sample-group-review', name: '设计评审组', description: '设计和质量联合评审', enabled: true, memberIds: ['sample-user-design-1', 'sample-user-design-2', 'sample-user-quality-1'] },
    { id: 'sample-group-operations', name: '运营支持组', description: '运营、财务和项目支持', enabled: true, memberIds: ['sample-user-operations-1', 'sample-user-finance-1', 'sample-user-projects-2', 'song'] },
    { id: 'sample-group-pilot', name: '知识共创试点组', description: '试点已结束', enabled: false, memberIds: ['sample-user-product-2', 'sample-user-hr-1'] },
  ]
  for (const group of groups) {
    if (state.organizationGroups.some(existing => existing.id === group.id || existing.name === group.name)) continue
    const memberIds = group.memberIds.filter(id => users.has(id))
    state.organizationGroups.push({ ...group, memberIds, capabilityIds: [] })
  }

  const departmentExists = (id: string) => state.organizationDepartments.some(department => department.id === id)
  const fromGroup = (groupId: string): ResourceGrant[] => state.organizationGroups.find(group => group.id === groupId)
    ?.memberIds.map(id => ({ subject: 'member' as const, id, sourceGroupIds: [groupId], permission: 'use' as const })) ?? []
  const presentMembers = (members: NonNullable<MemberGrantPolicy['members']>) => members.filter(member => users.has(member.id))
  const assistantGrants: ResourceGrant[] = []
  const skillGrants: ResourceGrant[] = []
  if (departmentExists('department-delivery')) {
    assistantGrants.push({ subject: 'department', id: 'department-delivery', permission: 'use', departmentPolicy: {
      permissions: ['use'], members: presentMembers([
        { id: 'sample-user-projects-2', permissions: [] },
      ]),
    } })
    skillGrants.push({ subject: 'department', id: 'department-delivery', permission: 'copy', departmentPolicy: {
      permissions: ['copy'], members: presentMembers([
        { id: 'sample-user-projects-2', permissions: ['use'] },
      ]),
    } })
  }
  if (departmentExists('department-quality')) {
    assistantGrants.push({ subject: 'department', id: 'department-quality', permission: 'use' })
    skillGrants.push({ subject: 'department', id: 'department-quality', permission: 'copy' })
  }
  assistantGrants.push(...fromGroup('sample-group-operations'))
  skillGrants.push(...fromGroup('sample-group-review'))

  const assistantId = 'sample-assistant-delivery-permissions'
  if (!state.assistants.some(assistant => assistant.id === assistantId)) {
    state.assistants.push({ id: assistantId, userId: 'org', creatorId: 'lin', scope: 'organization',
      name: '交付协作助理（授权演示）', description: '汇总交付进度、风险和待办，可查看整组授权及成员例外。',
      instructions: '按进度、风险和下一步汇总交付情况。', resourceIds: [], grants: assistantGrants, editorIds: users.has('lin') ? ['lin'] : [] })
  }
  const skillId = 'sample-skill-delivery-permissions'
  if (!state.resources.some(resource => resource.id === skillId)) {
    state.resources.push({ id: skillId, type: '技能', ownerId: 'org', scope: 'organization', status: '可用',
      name: '交付材料核查（授权演示）', description: '核查交付材料的完整性，可查看使用权与复制权。',
      skillInstructions: '逐项核对交付材料的名称、版本和责任人。', allowedUserIds: [], grants: skillGrants, editorIds: users.has('lin') ? ['lin'] : [] })
  }
  state.resourcePermissionSampleVersion = 1
  return true
}
