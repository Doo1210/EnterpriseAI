<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { passwordIssue, passwordLengthHint, passwordResetIssue } from '@/memberAccount'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import type { User } from '@/stores/platform'

const member = defineModel<User>()
const organization = useOrganizationAdminStore()
const password = ref('')
const confirmation = ref('')
const issue = computed(() => passwordResetIssue(password.value, confirmation.value))
watch(member, () => {
  password.value = ''
  confirmation.value = ''
})

function save() {
  if (!member.value || issue.value) return
  if (!organization.resetMemberPassword(member.value.id, password.value, confirmation.value)) {
    ElMessage.warning('无法重置密码，请检查账号和操作权限')
    return
  }
  member.value = undefined
  ElMessage.success('密码已重置')
}
</script>

<template>
  <el-dialog :model-value="!!member" title="重置密码" width="min(420px, calc(100vw - 24px))"
    :close-on-click-modal="false" align-center append-to-body destroy-on-close @close="member = undefined">
    <el-form v-if="member" id="password-reset-form" label-position="top" @submit.prevent="save">
      <p class="reset-account">{{ member.name }}（{{ member.loginName || member.id }}）</p>
      <p class="reset-note">确认后立即重置密码，其他资料仍需单独保存。</p>
      <el-form-item label="新密码" required :error="password && passwordIssue(password, '新密码')">
        <el-input v-model="password" type="password" aria-label="新密码" :placeholder="passwordLengthHint" autocomplete="new-password" />
      </el-form-item>
      <el-form-item label="确认新密码" required :error="confirmation && confirmation !== password ? '两次输入的密码不一致' : ''">
        <el-input v-model="confirmation" type="password" aria-label="确认新密码" placeholder="请再次输入新密码" autocomplete="new-password" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="member = undefined">取消</el-button>
      <el-button type="primary" form="password-reset-form" native-type="submit" :disabled="!!issue">确认重置</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.reset-account { margin: 0 0 4px; font-weight: 600; overflow-wrap: anywhere; }
.reset-note { margin: 0 0 16px; color: var(--muted); font-size: 13px; line-height: 1.5; }
</style>
