<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, ElTreeSelect } from 'element-plus'
import { capabilityResponsibilities, useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { buildDepartmentTree } from '@/stores/organizationAdminData'
import { roleRequiresDepartmentScope } from '@/stores/organizationRoles'
import { usePlatformStore, type User } from '@/stores/platform'
import { useUnsavedChanges } from '@/useUnsavedChanges'

const props = defineProps<{ member?: User; defaultDepartmentId?: string }>()
const open = defineModel<boolean>({ required: true })
const organization = useOrganizationAdminStore()
const platform = usePlatformStore()
const draft = reactive({
  name: '', loginName: '', mobile: '', email: '', departmentId: '', status: 'active' as NonNullable<User['status']>,
  roleId: '', groupIds: [] as string[], managementDepartmentIds: [] as string[], assignableCapabilityIds: [] as string[],
})
const initialPassword = ref('')
const minimumPasswordLength = 10
const validPassword = computed(() => !!initialPassword.value.trim() && Array.from(initialPassword.value).length >= minimumPasswordLength)
const passwordError = computed(() => initialPassword.value && !validPassword.value ? `初始密码至少 ${minimumPasswordLength} 位` : '')
const snapshot = ref('')
const dirty = computed(() => open.value && (!!initialPassword.value || JSON.stringify(draft) !== snapshot.value))
const { beforeClose, confirmDiscard } = useUnsavedChanges(dirty)
const tree = computed(() => buildDepartmentTree(organization.visibleDepartments))
const currentRole = computed(() => props.member && organization.managementRoleFor(props.member))
const roleOptions = computed(() => {
  const choices = organization.selectableUserRoles
  const current = currentRole.value
  return current && !choices.some(role => role.id === current.id) ? [...choices, current] : choices
})
const roleLocked = computed(() => !!props.member && !organization.canEditMemberRole(props.member))
const selectedRole = computed(() => roleOptions.value.find(role => role.id === draft.roleId))
const requiresScope = computed(() => !!selectedRole.value && roleRequiresDepartmentScope(selectedRole.value))
const scopeLocked = computed(() => roleLocked.value || !selectedRole.value?.enabled)
const selectedGroupResources = computed(() => {
  const ids = new Set(organization.userGroups.filter(group => group.enabled && draft.groupIds.includes(group.id)).flatMap(group => group.capabilityIds))
  return organization.capabilities.filter(item => ids.has(item.id)).map(item => item.name)
})
const valid = computed(() => !!draft.name.trim() && !!draft.roleId
  && (!!props.member || (!!draft.loginName.trim() && validPassword.value && !!draft.departmentId))
  && (!requiresScope.value || scopeLocked.value || draft.managementDepartmentIds.length > 0))

watch(open, visible => {
  initialPassword.value = ''
  if (!visible) return
  const member = props.member
  Object.assign(draft, { name: member?.name ?? '', loginName: member?.loginName ?? '', mobile: member?.mobile ?? '', email: member?.email ?? '',
    departmentId: member?.departmentId ?? props.defaultDepartmentId ?? '', status: member?.status ?? 'active',
    roleId: currentRole.value?.id ?? '', groupIds: [], managementDepartmentIds: [...(member?.managementDepartmentIds ?? [])],
    assignableCapabilityIds: [...(member?.assignableCapabilityIds ?? [])] })
  snapshot.value = JSON.stringify(draft)
})

async function cancel() {
  if (await confirmDiscard()) open.value = false
}

async function save() {
  if (!valid.value) return
  const member = props.member
  if (member && member.status !== 'disabled' && draft.status === 'disabled') {
    const sharedOwned = [
      ...platform.assistants.filter(item => platform.assistantOwner(item) === member.id && platform.effectiveAssignmentMembers(item.id, platform.resourceAssignments(item.id)).some(user => user.id !== member.id)),
      ...platform.resources.filter(item => item.type === '技能' && platform.skillOwner(item) === member.id && platform.effectiveAssignmentMembers(item.id, platform.resourceAssignments(item.id)).some(user => user.id !== member.id)),
    ]
    const duties = [...new Set([...organization.capabilities.filter(item => capabilityResponsibilities(item, member.id)).map(item => item.name), ...sharedOwned.map(item => item.name)])]
    try {
      await ElMessageBox.confirm(`停用「${member.name}」后将停止账号访问。${duties.length ? '该用户还负责 ' + duties.join('、') + '，请核对职责交接。' : ''}`,
        '停用用户账号', { type: 'warning', confirmButtonText: '确认停用', cancelButtonText: '返回检查' })
    } catch { return }
  }
  const saved = member ? organization.updateMember(member.id, draft) : organization.createMember(draft)
  if (!saved) {
    ElMessage.warning('请检查用户信息、用户名是否重复以及所选角色与分组')
    return
  }
  open.value = false
  ElMessage.success(member ? '用户信息已保存' : '用户已添加')
}
</script>

<template>
  <el-dialog v-model="open" :before-close="beforeClose" :close-on-click-modal="false" :title="props.member ? '编辑用户' : '新增用户'"
    width="min(660px, calc(100vw - 24px))" class="user-editor-dialog" align-center append-to-body>
    <el-form id="organization-user-form" label-position="top" class="user-form" @submit.prevent="save">
      <section v-if="!props.member && open" class="user-form-credentials" aria-labelledby="user-credentials-title">
        <h3 id="user-credentials-title">登录凭据</h3>
        <div class="user-form-grid">
          <el-form-item label="用户名" required>
            <el-input v-model="draft.loginName" aria-label="用户名" aria-required="true" placeholder="请输入登录时使用的用户名" maxlength="40" autocomplete="off" />
          </el-form-item>
          <el-form-item label="初始密码" required :error="passwordError">
            <el-input v-model="initialPassword" aria-label="初始密码" aria-required="true" type="password" show-password
              :placeholder="`至少 ${minimumPasswordLength} 位`" autocomplete="new-password" />
          </el-form-item>
        </div>
      </section>
      <div class="user-form-grid">
        <el-form-item label="姓名" required><el-input v-model="draft.name" aria-label="姓名" placeholder="请输入姓名" maxlength="50" /></el-form-item>
        <el-form-item v-if="props.member" label="登录名"><el-input v-model="draft.loginName" aria-label="登录名" placeholder="可选" maxlength="40" autocomplete="off" /></el-form-item>
        <el-form-item label="手机号"><el-input v-model="draft.mobile" aria-label="手机号" placeholder="可选" maxlength="24" inputmode="tel" /></el-form-item>
        <el-form-item label="邮箱"><el-input v-model="draft.email" aria-label="邮箱" placeholder="可选" maxlength="120" inputmode="email" /></el-form-item>
        <div :class="props.member ? 'user-form-grid user-form-access' : 'user-form-access-create'">
          <el-form-item label="所属部门" :required="!props.member">
            <ElTreeSelect v-if="!props.member" v-model="draft.departmentId" :data="tree" node-key="id" :props="{ label: 'name' }" check-strictly filterable
              :render-after-expand="false" :default-expanded-keys="tree.map(node => node.id)" aria-label="所属部门" placeholder="请选择部门" />
            <span v-else>{{ props.member.department || '未分配' }}</span>
          </el-form-item>
          <el-form-item label="账号状态">
            <el-select v-model="draft.status" aria-label="账号状态" :disabled="props.member?.id === platform.currentUser.id">
              <el-option label="已启用" value="active" /><el-option label="已停用" value="disabled" />
            </el-select>
          </el-form-item>
          <el-form-item label="角色" required>
            <el-select v-model="draft.roleId" filterable aria-label="角色" placeholder="请选择角色" :disabled="roleLocked">
              <el-option v-for="role in roleOptions" :key="role.id" :label="role.name" :value="role.id" :disabled="!role.enabled" />
            </el-select>
          </el-form-item>
          <el-form-item v-if="!props.member" label="用户分组" class="user-form-groups">
            <el-select v-model="draft.groupIds" multiple filterable clearable collapse-tags :max-collapse-tags="2" placement="top-start" aria-label="用户分组"
              :disabled="!organization.isAdmin" :placeholder="organization.isAdmin ? '可选，可多选' : '由系统管理员设置'">
              <el-option v-for="group in organization.userGroups" :key="group.id" :label="group.name + (group.enabled ? '' : ' · 已停用')" :value="group.id" />
            </el-select>
          </el-form-item>
          <template v-if="requiresScope">
            <el-form-item label="可管理部门" required>
              <el-select v-model="draft.managementDepartmentIds" multiple filterable collapse-tags aria-label="可管理部门" placeholder="请选择可管理的部门" :disabled="scopeLocked">
                <el-option v-for="department in organization.departments" :key="department.id" :value="department.id" :label="department.name" />
              </el-select>
            </el-form-item>
            <el-form-item label="可分配能力">
              <el-select v-model="draft.assignableCapabilityIds" multiple filterable collapse-tags aria-label="可分配能力" placeholder="可选，可多选" :disabled="scopeLocked">
                <el-option v-for="capability in organization.capabilities" :key="capability.id" :value="capability.id" :label="capability.name" />
              </el-select>
            </el-form-item>
          </template>
        </div>
      </div>
      <p v-if="selectedGroupResources.length && draft.status === 'active'" class="muted group-access-note">通过所选分组获得使用权 · {{ selectedGroupResources.join('、') }}</p>
    </el-form>
    <template #footer>
      <div class="user-form-actions">
        <el-button @click="cancel">取消</el-button>
        <el-button type="primary" native-type="submit" form="organization-user-form" :disabled="!valid">{{ props.member ? '保存修改' : '保存' }}</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.user-form { display: grid; gap: 16px; }
.user-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 16px; }
.user-form-grid .el-form-item { display: grid; grid-template-columns: 5.2em minmax(0, 1fr); align-items: center; gap: 8px; min-width: 0; margin: 0; }
.user-form-grid :deep(.el-form-item__label) { height: auto; margin: 0; padding: 0; line-height: 1.5; }
.user-form-grid :deep(.el-form-item__content) { min-width: 0; }
.user-form-grid .el-select { width: 100%; }
.user-form-access, .user-form-credentials { padding: 14px; border: 1px solid var(--admin-stroke); border-radius: 9px; background: var(--admin-panel-tint); }
.user-form-credentials h3 { margin: 0 0 12px; font-size: 14px; line-height: 1.4; }
.user-form-credentials :deep(.el-form-item__error) { position: static; margin-top: 3px; }
.user-form-access, .user-form-groups { grid-column: 1 / -1; }
.user-form-access-create { display: contents; }
.group-access-note { margin: 0; font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; }
.user-form-actions { display: flex; justify-content: flex-end; }
:global(.user-editor-dialog .el-dialog__body) { max-height: calc(100dvh - 145px); overflow-y: auto; }
@media (max-width: 560px) {
  .user-form-grid { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .user-form-grid .el-form-item { grid-template-columns: minmax(0, 1fr); gap: 5px; }
  .user-form-access, .user-form-credentials { padding: 10px; }
}
</style>
