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

const userCells = ['导入验收用户', 'imported.user', '企业总部/导入验收父部门/导入验收子部门', '00123456', 'import@example.invalid']
const userSheet = sheet(userImportHeaders, userCells)
const userPlan = admin.previewOrganizationImport('user', userSheet)
assert.equal(admin.importOrganization(userSheet, userPlan), 1)
const user = platform.users.find(item => item.loginName === userCells[1])!
assert.equal(user.departmentId, child.id)
assert.equal(user.role, 'member')
assert.equal(user.mobile, '00123456')
assert(admin.changes.some(change => change.action === '导入用户' && change.targetId === user.id))
assert(admin.changes.some(change => change.action === '导入部门' && change.targetId === child.id))
assert.equal(admin.previewOrganizationImport('user', userSheet).rows[0]?.action, 'skip')
assert.equal(admin.importOrganization(userSheet, userPlan), undefined)

const duplicateUsers = sheet(userImportHeaders, ['用户一', 'same.login', '企业总部'], ['用户二', 'SAME.LOGIN', '企业总部'])
const duplicatePlan = admin.previewOrganizationImport('user', duplicateUsers)
assert.equal(duplicatePlan.rows[1]?.action, 'error')
assert.equal(admin.importOrganization(duplicateUsers, duplicatePlan), undefined)
assert(!platform.users.some(item => item.loginName === 'same.login'))

const staleUsers = sheet(userImportHeaders, ['用户一', 'stale.import', '企业总部'])
const stalePlan = admin.previewOrganizationImport('user', staleUsers)
assert(admin.createMember({ name: '其他用户', loginName: 'stale.import', departmentId: 'department-hq', roleId: 'role-member',
  managementDepartmentIds: [], assignableCapabilityIds: [] }))
assert.equal(admin.importOrganization(staleUsers, stalePlan), undefined)
assert.equal(platform.users.filter(item => item.loginName === 'stale.import').length, 1)

assert(admin.saveRole({ name: '导入范围验收角色', description: '', kind: 'management', capabilityIds: [], managementPermissions: ['members'] }))
const delegatedRole = admin.roles.find(role => role.name === '导入范围验收角色')!
const delegatedUser = platform.users.find(item => item.id === 'zhou')!
assert(admin.updateMember(delegatedUser.id, { ...delegatedUser, roleId: delegatedRole.id,
  managementDepartmentIds: [child.id], assignableCapabilityIds: [] }))
platform.setCurrentUser(delegatedUser.id)
assert(admin.canImportUsers)
assert.throws(() => admin.previewOrganizationImport('department', departmentSheet), /无权/)
const delegatedSheet = sheet(userImportHeaders, ['委派用户', 'delegated.import', userCells[2]!])
assert.equal(admin.importOrganization(delegatedSheet, admin.previewOrganizationImport('user', delegatedSheet)), 1)
const outside = sheet(userImportHeaders, ['越权用户', 'outside.import', '企业总部'])
const outsidePlan = admin.previewOrganizationImport('user', outside)
assert.equal(outsidePlan.rows[0]?.action, 'error')
assert.equal(admin.importOrganization(outside, outsidePlan), undefined)
await nextTick()
setActivePinia(createPinia())
assert(usePlatformStore().users.some(item => item.loginName === 'delegated.import' && item.role === 'member'))
console.log('Organization import checks passed: nested departments, duplicate handling, no partial writes, stale preview, delegated scope, audit and snapshot restoration.')
