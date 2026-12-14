import { demoStorage } from '@/demoStorage'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { departmentImportHeaders, userImportHeaders } from '@/organizationImport'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'

demoStorage.set('ai-worker-platform-prototype-v2', '{}')
setActivePinia(createPinia())
const platform = usePlatformStore()
const admin = useOrganizationAdminStore()
platform.setCurrentUser('lin')

const sheet = (...rows: string[][]) => rows.map((cells, index) => ({ number: index + 1, cells }))
const departmentSheet = sheet(departmentImportHeaders,
  ['导入验收子部门', '企业总部/导入验收父部门'], ['导入验收父部门', '企业总部'], ['财务部', '企业总部'])
const departmentPlan = admin.previewOrganizationImport('department', departmentSheet)
assert.deepEqual(departmentPlan.rows.map(row => row.action), ['create', 'create', 'skip'])
assert(!admin.departments.some(department => department.name === '导入验收父部门'))
assert.equal(admin.importOrganization(departmentSheet, departmentPlan), 2)
const parent = admin.departments.find(department => department.name === '导入验收父部门')!
const child = admin.departments.find(department => department.name === '导入验收子部门')!
assert.equal(child.parentId, parent.id)
assert.equal(admin.importOrganization(departmentSheet, departmentPlan), undefined)

const invalidDepartments = sheet(departmentImportHeaders, ['本批不能新增', '企业总部'], ['无效子部门', '企业总部/不存在'])
const invalidDepartmentPlan = admin.previewOrganizationImport('department', invalidDepartments)
assert(invalidDepartmentPlan.rows.some(row => row.action === 'error' && row.number === 3))
assert.equal(admin.importOrganization(invalidDepartments, invalidDepartmentPlan), undefined)
assert(!admin.departments.some(department => department.name === '本批不能新增'))

const userPath = '企业总部/导入验收父部门/导入验收子部门'
const importPassword = 'Import-8'
const userCells = ['导入验收用户', 'imported.user', importPassword, userPath, '00123456', 'import@example.invalid']
assert.deepEqual(userImportHeaders, ['姓名', '登录名', '密码', '所属部门路径', '手机（可选）', '邮箱（可选）'])
const oldTemplate = sheet(['姓名', '登录名', '所属部门路径', '手机号', '邮箱'], ['旧用户', 'old.user', userPath])
assert.throws(() => admin.previewOrganizationImport('user', oldTemplate), /缺少「密码」列/)
const invalidPasswords = sheet(userImportHeaders, userCells, ['缺少密码', 'empty.user', '', userPath],
  ['密码过短', 'short.user', '1234567', userPath], ['空白密码', 'blank.user', '          ', userPath])
const invalidPlan = admin.previewOrganizationImport('user', invalidPasswords)
assert.deepEqual(invalidPlan.rows.map(row => row.message), [undefined, '请填写密码', '密码至少 8 位', '请填写密码'])
assert.equal(admin.importOrganization(invalidPasswords, invalidPlan), undefined)
assert(!platform.users.some(item => item.loginName === userCells[1]))
const userSheet = sheet(userImportHeaders, userCells)
const userPlan = admin.previewOrganizationImport('user', userSheet)
const previousSheet = sheet(['姓名', '登录名', '密码', '所属部门路径', '手机号', '邮箱'], userCells)
assert.deepEqual(admin.previewOrganizationImport('user', previousSheet), userPlan)
assert(!JSON.stringify(userPlan).includes(importPassword))
assert.equal(admin.importOrganization(sheet(userImportHeaders, userCells.map((cell, i) => i === 2 ? '' : cell)), userPlan), undefined)
assert.equal(admin.importOrganization(userSheet, userPlan), 1)
const user = platform.users.find(item => item.loginName === userCells[1])!
assert.equal(user.departmentId, child.id)
assert.equal(user.role, 'member')
assert.equal(user.mobile, '00123456')
assert.equal(user.email, 'import@example.invalid')
assert(!JSON.stringify([user, admin.changes]).includes(importPassword))
assert(admin.changes.some(change => change.action === '导入用户' && change.targetId === user.id))
assert(admin.changes.some(change => change.action === '导入部门' && change.targetId === child.id))
assert.equal(admin.previewOrganizationImport('user', userSheet).rows[0]?.action, 'skip')
assert.equal(admin.importOrganization(userSheet, userPlan), undefined)

// Exercise the same account operations on an imported user as on a manually created one.
const account = { ...user, roleId: 'role-member' }
assert(!admin.updateMember(user.id, { ...account, loginName: 'renamed' }))
assert(!admin.updateMember(user.id, { ...account, status: 'disabled' }))
assert(!admin.resetMemberPassword(user.id, '1234567', '1234567'))
assert(!admin.resetMemberPassword(user.id, 'Reset-08', 'Reset-09'))
assert(admin.resetMemberPassword(user.id, 'Reset-08', 'Reset-08'))
assert(!JSON.stringify([user, admin.changes]).includes('Reset-08'))
assert(admin.changes.some(change => change.targetId === user.id && change.action === '重置密码'))
assert(!admin.setMemberEnabled('lin', false))
assert(!admin.deleteDepartment('department-hq') && !admin.deleteDepartment(parent.id))
assert(!admin.saveDepartment({ ...parent, parentId: child.id }, parent.id))
assert(admin.saveDepartment({ ...child, leaderId: user.id }, child.id))
assert(admin.setMemberEnabled(user.id, false))
assert(!child.leaderId && !admin.deleteDepartment(child.id))
assert(admin.setMemberEnabled(user.id, true))
const group = admin.userGroups.find(item => item.id === 'sample-group-operations')!
const sample = 'sample-assistant-delivery-permissions'
assert(admin.updateMember(user.id, { ...account, groupIds: [group.id] }))
assert(platform.capabilityGrantSources(sample, user.id).includes('分组 · 运营支持组'))
assert(admin.saveDepartment({ ...child, leaderId: user.id }, child.id))
const originalParent = parent.parentId
assert(!admin.saveDepartment({ ...parent, parentId: parent.id }, parent.id))
assert(!admin.saveDepartment({ ...parent, parentId: 'missing' }, parent.id))
assert.equal(parent.parentId, originalParent)
assert(admin.saveDepartment({ ...parent, parentId: 'department-delivery' }, parent.id))
assert.equal(child.parentId, parent.id)
assert.equal(child.leaderId, user.id)
assert.equal(user.departmentId, child.id)
assert(platform.capabilityGrantSources(sample, user.id).includes('部门 · 产品与交付中心'))
assert(admin.changes.some(change => change.targetId === parent.id && change.action === '移动部门'))
assert(admin.saveDepartment({ ...parent, parentId: originalParent }, parent.id))
assert.deepEqual(platform.capabilityGrantSources(sample, user.id), ['分组 · 运营支持组'])
assert(admin.updateMember(user.id, { ...account, departmentId: 'department-delivery' }))
assert(!child.leaderId && group.memberIds.includes(user.id))
assert(platform.capabilityGrantSources(sample, user.id).includes('部门 · 产品与交付中心'))
assert(admin.updateMember(user.id, { ...account, groupIds: [] }))
assert(!group.memberIds.includes(user.id) && !platform.capabilityGrantSources(sample, user.id).length)
assert(admin.saveDepartment({ name: '临时空部门', parentId: parent.id }))
const emptyId = admin.departments.find(item => item.name === '临时空部门')!.id
const existing = platform.resourceAssignments(sample)
assert(platform.saveResourceAssignments(sample, [...existing, { subject: 'department', id: emptyId, permission: 'use' }], 'admin'))
assert(!admin.deleteDepartment(emptyId))
assert(platform.saveResourceAssignments(sample, existing, 'admin'))
assert(admin.deleteDepartment(emptyId))

const duplicateUsers = sheet(userImportHeaders, ['用户一', 'same.login', importPassword, '企业总部'], ['用户二', 'SAME.LOGIN', importPassword, '企业总部'])
const duplicatePlan = admin.previewOrganizationImport('user', duplicateUsers)
assert.equal(duplicatePlan.rows[1]?.action, 'error')
assert.equal(admin.importOrganization(duplicateUsers, duplicatePlan), undefined)
assert(!platform.users.some(item => item.loginName === 'same.login'))

const staleUsers = sheet(userImportHeaders, ['用户一', 'stale.import', importPassword, '企业总部'])
const stalePlan = admin.previewOrganizationImport('user', staleUsers)
assert(admin.createMember({ name: '其他用户', loginName: 'stale.import', password: 'manual-test-01', departmentId: 'department-hq', roleId: 'role-member' }))
assert.equal(admin.importOrganization(staleUsers, stalePlan), undefined)
assert.equal(platform.users.filter(item => item.loginName === 'stale.import').length, 1)

const initialCounts = [admin.departments.length, platform.users.length, admin.changes.length]
const parentPath = '企业总部/产品与交付中心/自动新增事业部'
const teamPath = parentPath + '/自动新增一组'
const first = ['一组成员甲', 'auto.one', importPassword, teamPath]
const invalidBatch = sheet(userImportHeaders, first,
  ['路径无效', 'auto.invalid', importPassword, '企业总部//研发组'],
  ['顶级部门不存在', 'auto.root', importPassword, '其他总部/研发组'],
  ['已存在的同名部门', 'auto.conflict', importPassword, parentPath + '/财务部'],
  ['同批部门冲突', 'auto.duplicate', importPassword, '企业总部/自动新增一组'],
  ['路径中重名', 'auto.repeat', importPassword, '企业总部/测试组/测试组'],
  ['名称过长', 'auto.length', importPassword, '企业总部/' + '长'.repeat(51)],
  ['路径过深', 'auto.depth', importPassword, '企业总部/' + Array.from({ length: 20 }, (_, i) => '层' + i).join('/')],
  ['缺少密码', 'auto.empty', '', '企业总部/无效用户部门'],
  [user.name, user.loginName!, importPassword, '企业总部/已有账号部门'])
const blocked = admin.previewOrganizationImport('user', invalidBatch)
assert(blocked.kind === 'user')
assert(blocked.rows.slice(1).every(row => row.action === 'error'))
assert.deepEqual(blocked.newDepartments.map(item => item.path), [parentPath, teamPath])
assert.equal(admin.importOrganization(invalidBatch, blocked), undefined)
const autoUsers = sheet(userImportHeaders, first, ['一组成员乙', 'auto.two', importPassword, teamPath],
  ['事业部成员', 'auto.three', importPassword, parentPath], userCells)
const autoPlan = admin.previewOrganizationImport('user', autoUsers)
assert(autoPlan.kind === 'user')
assert.deepEqual(autoPlan.newDepartments.map(item => item.path), [parentPath, teamPath])
assert.deepEqual(autoPlan.rows.map(row => row.action), ['create', 'create', 'create', 'skip'])
assert(!JSON.stringify(autoPlan).includes(importPassword))
assert.deepEqual([admin.departments.length, platform.users.length, admin.changes.length], initialCounts)
assert.equal(admin.importOrganization(autoUsers, autoPlan), 3)
const division = admin.departments.find(item => item.name === '自动新增事业部')!
const team = admin.departments.find(item => item.name === '自动新增一组')!
assert.equal(admin.departments.length, initialCounts[0]! + 2)
assert.equal(division.parentId, 'department-delivery')
assert.equal(team.parentId, division.id)
for (const login of ['auto.one', 'auto.two', 'auto.three']) {
  const member = platform.users.find(item => item.loginName === login)!
  assert.equal(member.departmentId, login === 'auto.three' ? division.id : team.id)
  assert(platform.capabilityGrantSources(sample, member.id).includes('部门 · 产品与交付中心'))
}
assert(admin.changes.some(change => change.targetId === team.id && change.action === '导入用户时创建部门'))
const repeated = admin.previewOrganizationImport('user', autoUsers)
assert(repeated.kind === 'user' && !repeated.newDepartments.length && repeated.rows.every(row => row.action === 'skip'))

const concurrent = sheet(userImportHeaders, ['预检过期', 'auto.stale', importPassword, '企业总部/预检后新建/不应创建'])
const reviewed = admin.previewOrganizationImport('user', concurrent)
assert(admin.saveDepartment({ name: '预检后新建', parentId: 'department-hq' }))
assert.equal(admin.importOrganization(concurrent, reviewed), undefined)
assert(!admin.departments.some(item => item.name === '不应创建'))
assert(!platform.users.some(item => item.loginName === 'auto.stale'))

assert(admin.saveRole({ name: '导入范围验收角色', description: '', kind: 'management', capabilityIds: [], managementPermissions: ['members'] }))
const managerRole = admin.roles.find(role => role.name === '导入范围验收角色')!
const manager = platform.users.find(item => item.id === 'zhou')!
assert(admin.updateMember(manager.id, { ...manager, roleId: managerRole.id }))
platform.setCurrentUser(manager.id)
assert(admin.canImportUsers)
assert(!admin.resetMemberPassword('lin', 'Reset-08', 'Reset-08'))
assert(!admin.setMemberEnabled('lin', false))
assert(!admin.updateMember(user.id, { ...account, groupIds: [group.id] }))
assert(!admin.updateMember(user.id, { ...account, roleId: 'role-admin' }))
assert.doesNotThrow(() => admin.previewOrganizationImport('department', departmentSheet))
const branchSheet = sheet(userImportHeaders, ['分部用户', 'branch.import', importPassword, userPath + '/分部新部门'])
assert.equal(admin.importOrganization(branchSheet, admin.previewOrganizationImport('user', branchSheet)), 1)
assert.equal(admin.departments.find(item => item.name === '分部新部门')?.parentId, child.id)
const outside = sheet(userImportHeaders, ['总部用户', 'outside.import', importPassword, '企业总部'])
const outsidePlan = admin.previewOrganizationImport('user', outside)
assert.equal(admin.importOrganization(outside, outsidePlan), 1)
const restrictedPlan = admin.previewOrganizationImport('user', concurrent)
platform.setCurrentUser('song')
assert(!admin.saveDepartment({ ...parent, parentId: 'department-delivery' }, parent.id))
assert.equal(parent.parentId, originalParent)
assert.throws(() => admin.previewOrganizationImport('department', departmentSheet), /无权/)
assert.throws(() => admin.previewOrganizationImport('user', outside), /无权/)
assert.throws(() => admin.importOrganization(concurrent, restrictedPlan), /无权/)
assert(!admin.departments.some(item => item.name === '不应创建'))
await nextTick()
setActivePinia(createPinia())
assert(usePlatformStore().users.some(item => item.loginName === 'branch.import' && item.role === 'member'))
console.log('Organization import checks passed: nested departments, duplicate handling, no partial writes, stale preview, user management permission, audit and snapshot restoration.')
