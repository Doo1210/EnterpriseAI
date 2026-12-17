<script setup lang="ts">
import { computed, h, ref } from 'vue'
import { ElCheckbox, ElMessage, ElMessageBox } from 'element-plus'
import { usePlatformStore } from '@/stores/platform'
import { useResourceManagementStore } from '@/stores/resourceManagement'

const props = defineProps<{ id: string; name: string }>()
const platform = usePlatformStore()
const management = useResourceManagementStore()
const suspended = computed(() => platform.capabilitySuspended(props.id))

async function toggle() {
  const { id, name } = props
  const enable = suspended.value
  if (!enable) {
    const count = platform.bundleAuthorizedMemberIds(id).length
    const impact = count ? `${count} 位已授权成员将无法在工作门户中看到或使用该功能。` : '工作门户将不再展示或提供该功能。'
    try {
      await ElMessageBox.confirm(impact + '管理后台会保留该应用、授权和数据。重新启用后，原授权继续生效。', `确认停用「${name}」？`, {
        type: 'warning', confirmButtonText: '确认停用', cancelButtonText: '取消',
      })
    } catch { return }
  }
  if (!management.toggle(id, enable)) {
    const reason = enable && platform.organizationResourceIssues(id, 'enable').join('；')
    ElMessage.warning(reason || (enable ? '无法启用，请检查插件及所需依赖是否可用。' : '无法停用，请检查操作权限。'))
    return
  }
  ElMessage.success(`已${enable ? '启用' : '停用'}「${name}」`)
}

async function confirmDeletion() {
  const { id, name } = props
  const issue = platform.capabilityRemovalIssue(id)
  if (issue) {
    await ElMessageBox.alert(issue, '无法删除', { type: 'warning', confirmButtonText: '知道了' }).catch(() => {})
    return
  }
  const source = platform.sourceBundleFor(id)
  const directory = platform.agentDirectories.find(item => item.extensionId === id)
  const target = platform.sharingTarget(id)
  const data = platform.capabilityDataSummary(id)
  const deleteData = ref(false)
  const notice = '将删除该应用实例及其配置，再次添加后需重新授权。'
    + (directory ? `「${directory.name}」目录及对应的角色菜单权限将一并移除。` : '')
    + (target?.kind === 'connector' && target.item.type === 'MCP' ? '「MCP」目录中的同一服务也将删除。' : '')
    + (source ? '来源插件将保留。' : '')
  try {
    await ElMessageBox.confirm(() => h('div', [
      h('div', notice),
      data && h('div', { class: 'capability-delete-data' }, [
        h(ElCheckbox, {
          modelValue: deleteData.value,
          'onUpdate:modelValue': (value) => { deleteData.value = value === true },
        }, () => '同时删除后台数据'),
        h('div', { class: deleteData.value ? 'capability-delete-warning' : 'muted', role: 'status' },
          deleteData.value ? `将永久删除 ${data}，无法恢复。` : `将保留 ${data}。`),
      ]),
    ]), `确认删除「${name}」？`, {
      type: 'warning', customClass: 'capability-delete-dialog',
      confirmButtonText: '确认删除', cancelButtonText: '取消', confirmButtonClass: 'el-button--danger',
    })
  } catch { return }
  if (deleteData.value && data !== platform.capabilityDataSummary(id)) {
    ElMessage.warning('后台数据已变化，请重新确认删除范围。')
    return
  }
  const error = platform.removeCapabilityInstance(id, deleteData.value)
  if (error) ElMessage.warning(error)
  else ElMessage.success(`已删除「${name}」`)
}
</script>

<template>
  <el-dropdown-item @click="toggle">{{ suspended ? '启用' : '停用' }}</el-dropdown-item>
  <el-dropdown-item divided class="capability-delete" @click="confirmDeletion">删除</el-dropdown-item>
</template>

<style>
.capability-delete-dialog .el-message-box__status { align-self: flex-start; }
.capability-delete-data { margin-top: 12px; padding-top: 6px; border-top: 1px solid var(--el-border-color-lighter); font-size: 13px; }
.capability-delete-warning, .el-dropdown-menu__item.capability-delete { color: var(--el-color-danger-dark-2); }
.el-dropdown-menu__item.capability-delete:is(:hover, :focus) {
  background: var(--el-color-danger-light-9);
  color: var(--el-color-danger-dark-2);
}
</style>
