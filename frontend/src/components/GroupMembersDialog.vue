<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Check, Search, UserRoundMinus, X } from 'lucide-vue-next'
import { grantDirectory, matchesMember, type GrantSelection } from '@/grantMembers'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import type { OrganizationGroup } from '@/stores/organizationAdminData'
import { usePlatformStore } from '@/stores/platform'
import { useUnsavedChanges } from '@/useUnsavedChanges'
import ResourceGrantPicker from './ResourceGrantPicker.vue'
import DepartmentPathTooltip from './DepartmentPathTooltip.vue'

const props = defineProps<{ group?: OrganizationGroup }>()
const emit = defineEmits<{ close: [] }>()
const organization = useOrganizationAdminStore()
const platform = usePlatformStore()
const directory = computed(() => grantDirectory(platform.organizationDepartments, organization.visibleMembers, []))
const empty = new Set<string>()
const original = new Set(props.group?.memberIds)
const selected = ref(new Set(original))
const search = ref('')
const members = computed(() => directory.value.people.filter(person => selected.value.has(person.id) && matchesMember(person, search.value)))
const added = computed(() => [...selected.value].filter(id => !original.has(id)).length)
const removed = computed(() => [...original].filter(id => !selected.value.has(id)).length)
const changes = computed(() => [added.value && '新增 ' + added.value, removed.value && '移出 ' + removed.value].filter(Boolean).join(' · '))
const saved = ref(false)
useUnsavedChanges(computed(() => !saved.value && added.value + removed.value >= 2), ['detail'])

function choose({ ids, checked }: GrantSelection) {
  for (const id of ids) {
    if (checked) selected.value.add(id)
    else selected.value.delete(id)
  }
  if (checked) search.value = ''
}
function save() {
  const group = props.group
  if (!group || group.memberIds.length !== original.size || group.memberIds.some(id => !original.has(id))
    || !organization.saveGroup({ ...group, memberIds: [...selected.value] }, group.id)) {
    return ElMessage.warning('分组或账号状态已变更，请重新打开后核对')
  }
  saved.value = true
  ElMessage.success('分组成员已保存')
  emit('close')
}
</script>

<template>
  <el-dialog :model-value="true" :title="group ? group.name + ' · 管理成员' : '用户分组不存在'"
    width="min(880px, calc(100vw - 24px))" class="organization-dialog" :before-close="() => emit('close')"
    align-center append-to-body :close-on-click-modal="false">
    <div v-if="group" class="member-layout">
      <ResourceGrantPicker organization-only :directory="directory" :existing="empty" :pending="selected" :removed="empty"
        :allow-everyone="false" :members-only="false" @choose="choose" />
      <section aria-label="组内成员">
        <strong>组内成员 <span class="muted">{{ selected.size }}</span></strong>
        <el-input v-model="search" :prefix-icon="Search" aria-label="搜索组内成员" placeholder="搜索组内成员" clearable />
        <div class="member-rows">
          <div v-for="person in members" :key="person.id" class="member-row">
            <div>{{ person.name }}<small v-if="person.user.status === 'disabled'">（已停用）</small><small>{{ person.login }}</small></div>
            <DepartmentPathTooltip :path="person.path">
              <span class="muted">{{ person.department }}</span>
            </DepartmentPathTooltip>
            <el-button link :icon="UserRoundMinus" :aria-label="'移出' + person.name" @click="selected.delete(person.id)">移出</el-button>
          </div>
          <p v-if="!members.length" class="muted">{{ search ? '没有匹配的成员' : '请从组织树选择用户' }}</p>
        </div>
      </section>
    </div>
    <template #footer>
      <div class="organization-dialog-actions">
        <span v-if="group" class="change-summary muted" role="status">{{ changes || '增减组员不改变已授予的权限' }}</span>
        <el-button :icon="X" @click="emit('close')">{{ group ? '取消' : '关闭' }}</el-button>
        <el-button v-if="group" :icon="Check" type="primary" :disabled="!changes" @click="save">保存成员</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.member-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.12fr); gap: 16px; height: clamp(280px, 58dvh, 540px); }
section { min-height: 0; display: flex; flex-direction: column; gap: 8px; }
section strong span { margin-left: 6px; font-weight: normal; }
.member-rows { overflow-y: auto; min-height: 0; }
.member-rows p { text-align: center; }
.member-row { display: grid; grid-template-columns: 1fr 1fr auto; align-items: center; gap: 8px; padding: 9px 0; border-bottom: 1px solid var(--line); font-size: 13px; }
.member-row small { display: block; color: var(--muted); font-size: 12px; }
.member-row .el-button { font-size: 13px; }
.change-summary { align-self: center; margin-right: auto; font-size: 13px; }
@media (max-width: 680px) {
  .member-layout { grid-template-columns: 100%; grid-template-rows: 1fr 1fr; height: max(380px, 60dvh); gap: 10px; }
  .member-layout .grant-picker { border: 0; padding: 0; }
  .change-summary { text-align: left; width: 100%; }
}
</style>
