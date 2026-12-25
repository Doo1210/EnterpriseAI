<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Info, ShieldCheck, Users } from 'lucide-vue-next'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { configuredAdminMenus, configuredPortalMenus, hasDevelopmentMenu, type OrganizationRole } from '@/stores/organizationRoles'
import type { User } from '@/stores/platform'
import { adminDetailLocation } from '@/adminDetailDialog'
import RoleMenuMatrix from './RoleMenuMatrix.vue'
import DepartmentPathTooltip from './DepartmentPathTooltip.vue'
import { useListPaging } from '@/useListPaging'
import ListPagination from './ListPagination.vue'

const props = defineProps<{ role: OrganizationRole; members: User[]; showMembers: boolean }>()
const emit = defineEmits<{ close: [] }>()
const admin = useOrganizationAdminStore()
const development = computed(() => hasDevelopmentMenu(props.role))
const configured = computed(() => configuredAdminMenus(props.role, admin.menuGroups))
const menus = computed(() => configured.value.map(menu => menu.id))
const activeCount = computed(() => configuredPortalMenus(development.value).length + configured.value.filter(menu => !menu.paused).length)
const historical = computed(() => props.role.kind === 'business')
const capabilities = computed(() => admin.capabilities.filter(item => props.role.capabilityIds.includes(item.id)))
const heading = computed(() => props.showMembers ? '用户' : historical.value ? '资源权限' : '菜单权限')
const count = computed(() => props.showMembers ? props.members.length + ' 人'
  : (historical.value ? capabilities.value.length : activeCount.value) + ' 项')
const paging = useListPaging({
  directory: () => 'AdminRole-members-' + props.role.id, rows: true,
  total: () => props.members.length,
  filters: () => [],
})
function dateText(value?: string) {
  return value ? new Date(value).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Shanghai' }) : '—'
}
</script>

<template>
  <el-dialog :model-value="true" :before-close="() => emit('close')" :title="role.name + ' · ' + heading"
    width="min(720px, calc(100vw - 24px))" class="organization-dialog role-dialog role-details" align-center append-to-body>
    <template #header>
      <div class="role-heading">
        <span class="role-icon"><component :is="showMembers ? Users : ShieldCheck" :size="22" aria-hidden="true" /></span>
        <div class="role-title">
          <h2>{{ role.name }} · {{ heading }}<span>{{ count }}</span></h2>
          <p v-if="!showMembers && role.description">{{ role.description }}</p>
        </div>
      </div>
    </template>
    <section v-if="!showMembers" aria-label="角色权限">
      <template v-if="historical">
        <p v-for="item in capabilities" :key="item.id">{{ item.name }} · {{ item.type }}</p>
        <p class="muted">历史资源使用权按各用户已保存的授权记录生效。</p>
      </template>
      <template v-else>
        <p v-if="!role.enabled" class="role-hint"><Info :size="15" />角色已停用，保留以下权限配置。</p>
        <RoleMenuMatrix :model-value="menus" :development="development" />
      </template>
    </section>
    <section v-else aria-label="角色成员">
      <template v-if="members.length">
        <div :ref="paging.bind" class="members list-scroll" role="table" aria-label="用户">
          <div class="member member-header" role="row">
            <span role="columnheader">姓名 / 用户名</span><span role="columnheader">所属部门</span><span role="columnheader">关联时间</span>
          </div>
          <div v-for="member in paging.slice(members)" :key="member.id" class="member" role="row">
            <div role="cell">
              <component :is="admin.canManageUsers ? RouterLink : 'span'" class="member-name"
                :to="admin.canManageUsers ? adminDetailLocation('admin-members', member.id) : undefined">
                <span>{{ member.name }} <el-tag v-if="member.status === 'disabled'" size="small" type="info">账号已停用</el-tag></span>
                <small class="member-login">{{ member.loginName || '—' }}</small>
              </component>
            </div>
            <DepartmentPathTooltip :path="admin.departmentPath(member.departmentId)">
              <span role="cell">{{ member.department }}</span>
            </DepartmentPathTooltip>
            <time role="cell">{{ historical ? '—' : dateText(member.roleAssignedAt) }}</time>
          </div>
        </div>
        <ListPagination :paging="paging" />
      </template>
      <el-empty v-else description="暂无关联用户" :image-size="60" />
    </section>
    <template #footer>
      <div class="organization-dialog-actions">
        <span v-if="showMembers && !historical && admin.isAdmin" class="role-hint">
          <Info :size="15" /><span>用户的角色在<RouterLink :to="{ name: 'admin-members', query: { role: role.id } }">「用户管理」</RouterLink>中调整。</span>
        </span>
        <span v-else-if="!showMembers && role.builtin" class="role-hint"><Info :size="15" />内置角色的权限固定。</span>
        <span v-else-if="!showMembers && !historical" class="role-hint"><Info :size="15" />门户资源使用权需单独授权。</span>
        <el-button @click="emit('close')">关闭</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.role-heading, .role-title h2 { display: flex; align-items: center; }
.role-heading { gap: 12px; }
.role-icon { display: grid; place-items: center; flex: none; width: 42px; height: 42px; border-radius: 11px; color: var(--muted); background: var(--surface-muted); }
.role-title { min-width: 0; overflow-wrap: anywhere; }
.role-title h2 { flex-wrap: wrap; color: var(--text); font-size: 17px; gap: 4px 10px; margin: 0; line-height: 25px; }
.role-title h2 span { color: var(--muted); background: var(--surface-muted); padding: 0 7px; font-size: 12px; font-weight: 500; border-radius: 5px; line-height: 22px; }
.role-title p { margin: 4px 0 0; line-height: 1.6; color: var(--muted); font-size: 13px; }
.role-hint a { color: var(--link); }
.members { max-height: min(414px, 45dvh); border: 1px solid var(--line); border-radius: 9px; font-size: 13px; }
.member { display: grid; grid-template-columns: 1.2fr 1fr minmax(132px, 1fr); align-items: center; gap: 8px; padding: 8px 14px; overflow-wrap: anywhere; }
.member + .member { border-top: 1px solid var(--line); }
.member-name { display: grid; gap: 1px; line-height: 1.4; font-weight: 600; }
.member-login { color: var(--muted); font-size: 12px; font-weight: 400; }
.member a:hover { color: var(--link); }
.role-hint a:hover { text-decoration: underline; }
.member-header, time { font-size: 12px; line-height: 1.7; color: var(--muted); }
.member-header { background: var(--admin-panel-tint); border-radius: 9px 9px 0 0; position: sticky; top: 0; }
.member > :last-child { text-align: right; }
@media(max-width: 590px) {
  .role-heading { gap: 9px; align-items: flex-start; }
  .role-icon { width: 34px; height: 34px; }
  .role-title h2 { font-size: clamp(14px, 4vw, 15px); gap: 4px 6px; min-height: 34px; }
  .role-title h2 span { padding-inline: 5px; }
  .role-title p { margin: 2px 0 0 -43px; }
  .member { grid-template-columns: minmax(0, 1fr) minmax(120px, 40%); padding: 8px 10px; gap: 1px 8px; line-height: 1.4; }
  .member-header { display: none; }
  .member > div[role="cell"] { grid-row: span 2; }
  .member > span[role="cell"] { text-align: right; }
  .member time { line-height: 1.4; }
}
@media(max-width: 360px) {
  .member > div[role="cell"] { grid-column: 1 / -1; grid-row: auto; }
  .member > span[role="cell"] { text-align: left; }
}
</style>
