<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage, ElTooltip } from 'element-plus'
import { KeyRound } from 'lucide-vue-next'
import AdminPasswordResetDialog from '@/components/AdminPasswordResetDialog.vue'
import DepartmentSelectField from '@/components/DepartmentSelectField.vue'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { buildDepartmentTree } from '@/stores/organizationAdminData'
import { passwordIssue, passwordLengthHint } from '@/memberAccount'
import { usePlatformStore, type User } from '@/stores/platform'

const props = defineProps<{ member?: User; defaultDepartmentId?: string }>()
const open = defineModel<boolean>({ required: true })
const organization = useOrganizationAdminStore()
const platform = usePlatformStore()
const password = ref('')
const passwordMember = ref<User>()
const passwordError = computed(() => passwordIssue(password.value, '初始密码'))
const draft = reactive({
  name: '', loginName: '', mobile: '', email: '', departmentId: '', roleId: '', groupIds: [] as string[],
})
const tree = computed(() => buildDepartmentTree(organization.visibleDepartments))
const currentRole = computed(() => props.member && organization.managementRoleFor(props.member))
const roleOptions = computed(() => {
  const choices = organization.selectableUserRoles
  const current = currentRole.value
  return current && !choices.some(role => role.id === current.id) ? [...choices, current] : choices
})
const roleLocked = computed(() => !organization.isAdmin || (!!props.member && !organization.canEditMemberRole(props.member)))
const duplicate = computed(() => !props.member && !!draft.loginName.trim() && platform.users.some(user =>
  (user.loginName || user.id).toLowerCase() === draft.loginName.trim().toLowerCase()))
const valid = computed(() => !!draft.name.trim() && !!draft.roleId && !!draft.departmentId
  && (!!props.member || (!!draft.loginName.trim() && !duplicate.value && !passwordError.value)))

watch(open, visible => {
  password.value = ''
  passwordMember.value = undefined
  if (!visible) return
  const member = props.member
  Object.assign(draft, {
    name: member?.name ?? '', loginName: member?.loginName ?? '', mobile: member?.mobile ?? '', email: member?.email ?? '',
    departmentId: member?.departmentId ?? props.defaultDepartmentId ?? '', roleId: currentRole.value?.id ?? 'role-member',
    groupIds: member ? organization.userGroups.filter(group => group.memberIds.includes(member.id)).map(group => group.id) : [],
  })
})

function save() {
  if (!valid.value) return
  const member = props.member
  const saved = member
    ? organization.updateMember(member.id, { ...draft, loginName: member.loginName })
    : organization.createMember({ ...draft, password: password.value })
  if (!saved) {
    ElMessage.warning('请检查用户名、手机号、邮箱及所选部门、角色和分组')
    return
  }
  open.value = false
  ElMessage.success(member ? '用户信息已保存' : '用户已添加')
}
</script>

<template>
  <el-dialog v-model="open" :close-on-click-modal="false" :title="props.member ? '编辑用户' : '新增用户'"
    width="min(660px, calc(100vw - 24px))" class="user-editor-dialog" align-center append-to-body>
    <el-form id="organization-user-form" label-position="top" class="user-form" @submit.prevent="save">
      <div class="user-form-grid user-credentials" role="group" aria-label="登录信息">
        <el-form-item label="用户名" required :error="duplicate ? '用户名已存在' : ''">
          <el-input v-model="draft.loginName" aria-label="用户名" :disabled="!!member" placeholder="登录时使用的用户名" maxlength="40" autocomplete="off" />
        </el-form-item>
        <el-form-item v-if="!member" label="初始密码" required :error="password && passwordError">
          <el-input v-model="password" type="password" aria-label="初始密码" :placeholder="`请输入${passwordLengthHint}的密码`" autocomplete="new-password" />
        </el-form-item>
        <el-form-item v-else label="密码">
          <div class="user-password">
            <el-input disabled aria-label="密码" placeholder="••••••••" autocomplete="off" />
            <ElTooltip content="重置密码" placement="top" :show-after="200" :trigger-keys="[]" :enterable="false"
              :persistent="false" :disabled="!open || !!passwordMember">
              <button type="button" class="icon-button" aria-label="重置密码" aria-haspopup="dialog" @click="passwordMember = member">
                <KeyRound :size="17" aria-hidden="true" />
              </button>
            </ElTooltip>
          </div>
        </el-form-item>
      </div>
      <div class="user-form-grid" role="group" aria-label="用户资料">
        <el-form-item class="user-form-wide" label="姓名" required>
          <el-input v-model="draft.name" aria-label="姓名" placeholder="请输入姓名" maxlength="50" />
        </el-form-item>
        <DepartmentSelectField v-model="draft.departmentId" label="所属部门" required
          :active="open" :options="tree" placeholder="请选择部门" />
        <el-form-item label="角色" :class="{ 'user-form-wide': !organization.canManageGroups }" required>
          <el-select v-model="draft.roleId" filterable aria-label="角色" placeholder="请选择角色" :disabled="roleLocked">
            <el-option v-for="role in roleOptions" :key="role.id" :label="role.name" :value="role.id" :disabled="!role.enabled" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="organization.canManageGroups" label="用户分组">
          <el-select v-model="draft.groupIds" multiple filterable clearable collapse-tags collapse-tags-tooltip aria-label="用户分组" placeholder="可选，可多选">
            <el-option v-for="group in organization.userGroups" :key="group.id" :label="group.name + (group.enabled ? '' : ' · 已停用')"
              :disabled="member?.status === 'disabled' && !group.memberIds.includes(member.id)" :value="group.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="手机号"><el-input v-model="draft.mobile" aria-label="手机号" placeholder="可选" maxlength="24" inputmode="tel" /></el-form-item>
        <el-form-item label="邮箱"><el-input v-model="draft.email" aria-label="邮箱" placeholder="可选" maxlength="120" inputmode="email" /></el-form-item>
      </div>
      <p v-if="member && member.departmentId !== draft.departmentId" class="user-form-note">
        所属部门变更后，按新部门匹配授权。个人授权和用户分组不随部门变更。
      </p>
    </el-form>
    <template #footer>
      <div class="user-form-actions">
        <el-button @click="open = false">取消</el-button>
        <el-button type="primary" native-type="submit" form="organization-user-form" :disabled="!valid">{{ props.member ? '保存修改' : '保存' }}</el-button>
      </div>
    </template>
  </el-dialog>
  <AdminPasswordResetDialog v-model="passwordMember" />
</template>

<style scoped>
.user-form { display: grid; gap: 22px; padding-block: 6px; }
.user-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 16px; }
.user-credentials { padding-bottom: 22px; border-bottom: 1px solid var(--admin-stroke); }
.user-form-grid :deep(.el-form-item) { display: grid; grid-template-columns: 5.2em minmax(0, 1fr); align-items: start; gap: 8px; min-width: 0; margin: 0; }
.user-form-grid :deep(.el-form-item__label) { height: auto; margin: 0; padding: 0; line-height: var(--el-component-size, 32px); }
.user-form-grid :deep(.el-form-item__content) { min-width: 0; }
.user-form-grid .el-select { width: 100%; }
.user-form-grid :deep(.el-form-item__error) { position: static; margin-top: 3px; }
.user-form-wide, .user-form-grid :deep(.department-field) { grid-column: 1 / -1; }
.user-password { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 6px; width: 100%; }
.user-password .icon-button { width: 32px; height: 32px; color: var(--accent); }
.user-form-note { margin: 0; padding: 12px; border-radius: 8px; background: var(--admin-panel-tint); font-size: 13px; line-height: 1.6; }
.user-form-actions { display: flex; justify-content: flex-end; }
:global(.user-editor-dialog .el-dialog__body) { max-height: calc(100dvh - 145px); overflow-y: auto; }
@media (max-width: 560px) {
  .user-form { gap: 16px; padding-block: 0; }
  .user-credentials { padding-bottom: 16px; }
  .user-form-grid { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .user-form-grid :deep(.el-form-item) { grid-template-columns: minmax(0, 1fr); gap: 5px; }
  .user-form-grid :deep(.el-form-item__label) { line-height: 1.5; }
}
</style>
