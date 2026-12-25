<script setup lang="ts">
import { computed } from 'vue'
import { Blocks, CircleCheck, CircleMinus, CirclePause, Layers, Package, Settings, Users } from 'lucide-vue-next'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { configuredPortalMenus, portalMenus, systemSettingsGroup, type ManagementPermission, type RoleMenu } from '@/stores/organizationRoles'

const props = defineProps<{ modelValue: ManagementPermission[]; editable?: boolean }>()
const development = defineModel<boolean>('development', { required: true })
const emit = defineEmits<{ 'update:modelValue': [ids: ManagementPermission[]] }>()
const organization = useOrganizationAdminStore()
const icons = [Layers, Blocks, Users, Package, Settings]
const selected = (menu: RoleMenu) => props.modelValue.includes(menu.id)
const visibleGroups = computed(() => !props.editable && props.modelValue.includes('appearance')
  ? [...organization.menuGroups, systemSettingsGroup] : organization.menuGroups)
const groups = computed(() => visibleGroups.value.map(group => {
  const available = group.menus.filter(menu => !menu.paused)
  const count = available.filter(selected).length
  return { ...group, available, total: available.length, granted: count,
    checked: !!count && count === available.length, partial: !!count && count < available.length }
}))
const portal = computed(() => configuredPortalMenus(development.value))
const available = computed(() => groups.value.flatMap(group => group.available))

const paused = computed(() => groups.value.flatMap(group => group.menus.filter(menu => menu.paused).map(menu => menu.name)))
function toggle(menus: RoleMenu[], checked: boolean) {
  const ids = new Set(props.modelValue)
  for (const menu of menus) {
    if (menu.paused) continue
    if (checked) ids.add(menu.id)
    else ids.delete(menu.id)
  }
  emit('update:modelValue', [...ids])
}
</script>

<template>
  <div class="role-matrix" :class="{ editable }">
    <div class="matrix-title"><strong>工作门户菜单权限</strong><span>已选 {{ portal.length }} / {{ Object.keys(portalMenus).length }} 项</span></div>
    <section class="matrix-grid portal-menus" aria-label="工作门户菜单权限">
      <template v-for="menu in portalMenus" :key="menu.id">
        <el-checkbox v-if="editable" :model-value="portal.includes(menu)" :disabled="menu.id !== 'development'"
          :aria-label="menu.name" @change="menu.id === 'development' && (development = !!$event)">{{ menu.name }}</el-checkbox>
        <span v-else class="menu" :class="{ granted: portal.includes(menu) }"
          :aria-label="menu.name + (portal.includes(menu) ? '，已授权' : '，未授权')">
          <CircleCheck v-if="portal.includes(menu)" :size="16" /><CircleMinus v-else :size="16" />{{ menu.name }}
        </span>
      </template>
      <span class="home-label">默认首页为{{ portal[0].name }}</span>
    </section>
    <div class="matrix-title"><strong>后台菜单权限</strong><span>已选 {{ available.filter(selected).length }} / {{ available.length }} 项</span></div>
    <div v-if="!editable && !modelValue.length" class="matrix-grid no-menus">无后台菜单权限</div>
    <div v-else class="matrix-grid">
      <section v-for="(group, index) in groups" :key="group.name" :aria-label="group.name" class="matrix-row">
        <div class="group-name">
          <el-checkbox v-if="editable" :model-value="group.checked" :indeterminate="group.partial"
            :disabled="!group.available.length" :aria-label="'全选' + group.name" @change="toggle(group.available, !!$event)">
            {{ group.name }}
          </el-checkbox>
          <strong v-else><component :is="icons[index]" :size="15" />{{ group.name }}</strong>
          <span>{{ group.granted }} / {{ group.total }}{{ editable ? ' 项' : '' }}</span>
        </div>
        <div class="group-menus">
          <template v-for="menu in group.menus" :key="menu.id">
            <el-checkbox v-if="editable" :model-value="selected(menu)" :aria-label="menu.name"
              :disabled="menu.paused" @change="toggle([menu], !!$event)">{{ menu.name }}<small v-if="menu.paused">（暂停）</small></el-checkbox>
            <span v-else-if="menu.paused" class="menu" :aria-label="menu.name + (selected(menu) ? '，暂停，保留授权' : '，暂停，未授权')">
              <CirclePause :size="16" />{{ menu.name }}
            </span>
            <span v-else class="menu" :class="{ granted: selected(menu) }"
              :aria-label="menu.name + (selected(menu) ? '，已授权' : '，未授权')">
              <CircleCheck v-if="selected(menu)" :size="16" /><CircleMinus v-else :size="16" />
              {{ menu.name }}
            </span>
          </template>
        </div>
      </section>
    </div>
    <div v-if="!editable" class="matrix-legend">
      <span class="menu granted"><CircleCheck :size="16" />已授权</span>
      <span v-if="!development || groups.some(group => group.granted < group.total)" class="menu"><CircleMinus :size="16" />未授权</span>
      <span v-if="paused.length" class="menu"><CirclePause :size="16" />暂停</span>
    </div>
    <p v-if="paused.length" class="role-hint">「{{ paused.join('、') }}」暂不可用，保留原有授权，暂不计入可用菜单。</p>
  </div>
</template>

<style scoped>
.role-matrix { container-type: inline-size; font-size: 13px; }
.matrix-title { display: flex; align-items: center; justify-content: space-between; margin: 18px 0 8px; }
.matrix-title strong { font-weight: 600; }
.matrix-title span, .home-label, .no-menus { color: var(--muted); font-size: 12px; }
.matrix-title span { font-variant-numeric: tabular-nums; }
.matrix-grid { border: 1px solid var(--line); border-radius: 9px; overflow: hidden; }
.portal-menus { display: grid; grid-template-columns: repeat(3, 1fr) auto; align-items: center; gap: 8px; padding: 14px; }
.no-menus { padding: 14px; }
.portal-menus .el-checkbox.is-disabled :deep(.el-checkbox__label) { color: var(--muted); }
.matrix-row { display: grid; grid-template-columns: 160px minmax(0, 1fr); }
.matrix-row + .matrix-row { border-top: 1px solid var(--line); }
.group-name, .group-name strong, .menu, .matrix-legend { display: flex; align-items: center; gap: 6px; }
.group-name { padding: 15px 14px; justify-content: space-between; background: var(--admin-panel-tint, var(--surface-muted)); }
.group-name strong { font-weight: 600; }
.group-name strong svg, .group-name span, .menu, .matrix-legend .menu { color: var(--muted); }
.group-name span { font-size: 12px; font-variant-numeric: tabular-nums; }
.group-menus { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px 8px; align-items: center; padding: 17px 18px; }
.menu { min-width: 0; line-height: 20px; }
.menu svg { flex: none; }
.menu:not(.granted) svg { color: #a7b5c9; }
.menu.granted { color: var(--el-text-color-primary); }
.menu.granted svg { color: var(--accent); }
.matrix-legend { margin-top: 12px; flex-wrap: wrap; gap: 8px 17px; font-size: 12px; }
.editable .matrix-row { grid-template-columns: 146px minmax(0, 1fr); }
.editable .group-name { flex-direction: column; align-items: flex-start; justify-content: center; border-right: 1px solid var(--line); }
.editable .group-name > span { padding-left: 23px; }
.el-checkbox { margin: 0; height: auto; white-space: normal; min-width: 0; }
.el-checkbox :deep(.el-checkbox__label) { font-size: 13px; color: var(--el-text-color-primary); line-height: 20px; font-weight: 500; padding-left: 7px; }
.el-checkbox :deep(.el-checkbox__inner) { width: 16px; height: 16px; border-radius: 4px; }
.el-checkbox :deep(.el-checkbox__inner::after) { border-width: 0 2px 2px 0; width: 4px; height: 8px; }
@container (max-width: 550px) {
  .portal-menus { grid-template-columns: repeat(3, auto); justify-content: space-between; padding: 12px; }
  .home-label { grid-column: 1 / -1; }
  .matrix-row, .editable .matrix-row { grid-template-columns: 1fr; }
  .group-name, .editable .group-name { flex-direction: row; justify-content: space-between; align-items: center; padding: 9px 12px; border-right: 0; }
  .group-menus { padding: 12px; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .matrix-legend { gap: 6px 10px; }
}
</style>
