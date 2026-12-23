<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, Search } from 'lucide-vue-next'
import { usePlatformStore } from '@/stores/platform'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { organizationRoleLabels } from '@/stores/organizationAdminData'

const props = defineProps<{ signedOut: boolean }>()
const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ select: [id: string] }>()
const store = usePlatformStore()
const organization = useOrganizationAdminStore()
const query = ref('')
const currentId = computed(() => props.signedOut ? undefined : store.currentUser.id)
const accounts = computed(() => store.users.filter(user => user.status !== 'disabled').map(user => {
  const role = organization.managementRoleFor(user)?.name ?? organizationRoleLabels[user.role]
  const job = Object.values(organizationRoleLabels).includes(user.title) ? '' : user.title
  return {
    id: user.id, name: user.name, initials: user.initials, login: user.loginName || user.id,
    details: [user.department, job, role].filter(Boolean).join(' · '),
  }
}).sort((a, b) => Number(b.id === currentId.value) - Number(a.id === currentId.value)))
const results = computed(() => {
  const term = query.value.trim().toLowerCase()
  return accounts.value.filter(user => [user.name, user.login, user.details].some(field => field.toLowerCase().includes(term)))
})

function select(id: string) {
  open.value = false
  emit('select', id)
}
</script>

<template>
  <el-dialog v-model="open" :title="signedOut ? '选择演示账号' : '切换账号'" width="440px" align-center
    append-to-body destroy-on-close @closed="query = ''">
    <p class="demo-note">{{ signedOut ? '选择后自动填入演示用户名和密码，输入图形验证码即可登录。' : '仅用于原型演示，选择账号后进入工作门户。' }}</p>
    <el-input v-model="query" :prefix-icon="Search" aria-label="搜索演示账号" placeholder="搜索姓名、用户名、部门或角色" clearable />
    <div :key="query" class="demo-accounts">
      <button v-for="user in results" :key="user.id" type="button" class="demo-account"
        :disabled="user.id === currentId" @click="select(user.id)">
        <span class="account-avatar" aria-hidden="true">{{ user.initials }}</span>
        <span class="demo-account-info">
          <span class="demo-account-name">
            <strong>{{ user.name }}</strong>
            <small :title="user.login">{{ user.login }}</small>
            <span v-if="user.id === currentId" class="current-account"><Check :size="15" aria-hidden="true" />当前账号</span>
          </span>
          <small>{{ user.details }}</small>
        </span>
      </button>
      <p v-if="!results.length" class="no-accounts" role="status">未找到匹配的账号</p>
    </div>
  </el-dialog>
</template>

<style scoped>
.demo-note { margin: 0 0 12px; color: var(--muted); font-size: 13px; }
.demo-accounts { margin-top: 12px; height: clamp(96px, 100dvh - 200px, 384px); overflow-y: auto; overscroll-behavior: contain; }
.demo-account {
  display: flex; align-items: center; gap: 10px; width: 100%; min-height: 60px; padding: 8px 10px;
  background: transparent; color: var(--text); text-align: left; border: 0; border-radius: 8px; outline-offset: -2px;
}
.demo-account + .demo-account { margin-top: 4px; }
.demo-account:enabled:hover { background: var(--surface-muted); }
.demo-account:disabled { cursor: default; color: var(--accent); background: var(--soft); }
.demo-account:disabled .account-avatar { background: var(--surface); }
.demo-account-info { display: grid; flex: 1; min-width: 0; gap: 2px; overflow-wrap: anywhere; line-height: 1.45; }
.demo-account-name { display: flex; align-items: baseline; gap: 8px; }
.demo-account-name strong { font-weight: 600; }
.demo-account-name small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.demo-account-info small, .no-accounts { font-size: 13px; color: var(--muted); }
.current-account { display: flex; align-self: center; align-items: center; flex: none; gap: 4px; margin-left: auto; font-size: 12px; }
.no-accounts { margin: 32px 0; text-align: center; }
@media (max-width: 420px) {
  .demo-account { padding-inline: 6px; gap: 8px; }
  .demo-account-info small { font-size: 12px; }
  .demo-account-name { gap: 4px; }
}
</style>
