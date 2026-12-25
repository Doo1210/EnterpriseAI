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
  const role = organization.managementRoleFor(user)
  const job = Object.values(organizationRoleLabels).includes(user.title) ? '' : user.title
  return {
    id: user.id, name: user.name, initials: user.initials, login: user.loginName || user.id,
    department: user.department, roleId: role?.id,
    details: [user.department, job, role?.name ?? organizationRoleLabels[user.role]].filter(Boolean).join(' · '),
  }
}))
const quickSwitch = computed(() => !props.signedOut && !query.value.trim())
const roleOrder = ['role-admin', 'role-developer', 'role-member']
const shortcuts = computed(() => {
  // 固定常用角色的位置，切换后仅改变当前账号标记。
  const groups = new Map<string, typeof accounts.value>()
  for (const user of accounts.value) {
    if (!user.roleId) continue
    const group = groups.get(user.roleId) ?? []
    const limit = user.roleId === 'role-admin' ? 1 : 2
    if (group.length < limit) group.push(user)
    else if (user.id === currentId.value) group[limit - 1] = user
    groups.set(user.roleId, group)
  }
  const roles = organization.roles.filter(role => groups.has(role.id))
  const rank = (id: string) => roleOrder.includes(id) ? roleOrder.indexOf(id) : roleOrder.length
  return roles.sort((a, b) => rank(a.id) - rank(b.id)).map(role => ({
    id: role.id, label: role.name, users: groups.get(role.id)!,
  }))
})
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
  <el-dialog v-model="open" :title="signedOut ? '选择演示账号' : '切换账号'" :width="signedOut ? '440px' : 'min(480px, 94vw)'" align-center
    append-to-body destroy-on-close @closed="query = ''">
    <p v-if="signedOut" class="demo-note">选择后自动填入演示用户名和密码，输入图形验证码即可登录。</p>
    <el-input v-model="query" :prefix-icon="Search" aria-label="搜索演示账号" placeholder="搜索全部账号、姓名、部门或角色" clearable />
    <div v-if="quickSwitch" class="demo-accounts shortcuts">
      <div v-for="group in shortcuts" :key="group.id" class="role-row" role="group" :aria-label="group.label">
        <span class="role-name" :title="group.label">{{ group.label }}</span>
        <button v-for="user in group.users" :key="user.id" class="demo-account" type="button"
          :title="user.name + '（' + user.login + '） · ' + user.details"
          :disabled="user.id === currentId" @click="select(user.id)">
          <span class="account-avatar" aria-hidden="true">{{ user.initials }}</span>
          <span class="demo-account-info">
            <strong>{{ user.name }}</strong>
            <span v-if="user.id === currentId" class="current-account"><Check :size="13" aria-hidden="true" />当前账号</span>
            <small v-else>{{ user.department }}</small>
          </span>
        </button>
      </div>
    </div>
    <div v-else :key="query" class="demo-accounts">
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
.shortcuts { height:auto; max-height:calc(100dvh - 170px); }
.role-row { display:grid; grid-template-columns:100px repeat(2, minmax(0,1fr)); align-items:center; gap:6px; padding-block:5px; }
.role-row + .role-row { border-top:1px solid var(--line); }
.role-name { padding-left:4px; font-size:13px; font-weight:550; color:var(--text-secondary); overflow-wrap:anywhere; }
.shortcuts .demo-account { min-width:0; min-height:52px; padding:6px 8px; margin:0; gap:8px; }
.shortcuts .demo-account:enabled:hover { color:var(--accent); background:var(--soft); }
.shortcuts .current-account { margin:0; gap:3px; }
.shortcuts .demo-account-info { gap:0; }
.shortcuts strong { font-size:14px; font-weight:550; }
.shortcuts small { font-size:12px; }
.shortcuts strong, .shortcuts small { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
@media (max-width: 420px) {
  .role-row { grid-template-columns:82px repeat(2, minmax(0,1fr)); gap:2px; }
  .role-name { padding-left:0; }
  .shortcuts .demo-account { padding-inline:4px; }
  .shortcuts .account-avatar { display:none; }
  .demo-account { padding-inline: 6px; gap: 8px; }
  .demo-account-info small { font-size: 12px; }
  .demo-account-name { gap: 4px; }
}
</style>
