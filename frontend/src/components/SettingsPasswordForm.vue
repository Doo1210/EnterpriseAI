<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Info } from 'lucide-vue-next'
import { passwordIssue } from '@/memberAccount'

const emit = defineEmits<{ close: [] }>()
const original = ref('')
const password = ref('')
const confirmation = ref('')
const passwordError = computed(() => passwordIssue(password.value, '新密码')
  || (Array.from(password.value).length > 32 ? '新密码最多 32 位' : ''))
const mismatch = computed(() => password.value !== confirmation.value)
const canSubmit = computed(() => !!original.value.trim() && !passwordError.value && !mismatch.value)

function changePassword() {
  if (!canSubmit.value) return
  ElMessage.success('密码校验通过，演示环境未保存密码')
  emit('close')
}
</script>

<template>
  <el-form class="password-form" label-position="top" @submit.prevent="changePassword">
    <p><Info :size="15" aria-hidden="true" />演示环境仅校验输入，请勿填写真实密码。</p>
    <el-form-item label="原密码" required>
      <el-input v-model="original" aria-label="原密码" type="password" placeholder="请输入原密码" autocomplete="off" />
    </el-form-item>
    <el-form-item label="新密码" required :error="password && passwordError">
      <el-input v-model="password" aria-label="新密码" type="password" placeholder="8～32 位" autocomplete="new-password" />
    </el-form-item>
    <el-form-item label="确认新密码" required :error="confirmation && mismatch ? '两次输入的密码不一致' : ''">
      <el-input v-model="confirmation" aria-label="确认新密码" type="password" placeholder="请再次输入新密码" autocomplete="new-password" />
    </el-form-item>
    <div class="actions">
      <el-button @click="emit('close')">取消</el-button>
      <el-button type="primary" native-type="submit" :disabled="!canSubmit">确认修改</el-button>
    </div>
  </el-form>
</template>

<style scoped>
.password-form p { display: flex; gap: 7px; margin: 0 0 20px; color: var(--muted); font-size: 13px; line-height: 20px; }
.password-form p svg { flex: none; margin-top: 2px; }
.password-form .el-form-item { margin-bottom: 22px; }
.password-form :deep(.el-input__wrapper) { min-height: 36px; }
.actions { display: flex; justify-content: flex-end; padding-top: 6px; }
</style>
