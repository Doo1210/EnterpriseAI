<script setup lang="ts">
import { computed, h, ref } from 'vue'
import { ElCheckbox, ElMessage, ElMessageBox } from 'element-plus'
import { usePlatformStore } from '@/stores/platform'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import type { DeleteTarget } from './DeleteByNameDialog.vue'

const props = defineProps<{ id: string; name: string; application?: boolean; manage: () => void }>()
const emit = defineEmits<{ verifyName: [target: DeleteTarget] }>()
const platform = usePlatformStore()
const management = useResourceManagementStore()
const suspended = computed(() => props.application ? platform.capabilitySuspended(props.id) : platform.agentResourceSuspended(props.id))

async function toggle() {
  const { id, name } = props
  const enable = suspended.value
  if (!enable) {
    const count = platform.bundleAuthorizedMemberIds(id).length
    const impact = count ? `已授权的 ${count} 位成员将无法继续使用该资源。` : '停用期间，成员无法使用该资源。'
    const target = platform.sharingTarget(id)
    const portal = props.application || target?.kind === 'connector'
      ? '资源库卡片将标记为「已停用」。' + (target?.kind === 'extension' || target?.kind === 'workbench'
        ? '个人入口将关闭，成员无法调整。' : '助理配置中将隐藏该资源。')
      : ''
    try {
      await ElMessageBox.confirm(impact + portal + '保留授权、配置和数据，重新启用后按有效授权和个人设置恢复使用。', `确认停用「${name}」？`, {
        type: 'warning', confirmButtonText: '确认停用', cancelButtonText: '取消',
      })
    } catch { return }
  }
  if (!management.toggle(id, enable)) {
    const mcpError = platform.organizationConnections.find(item => item.type === 'MCP' && item.id === id)?.lastError
    const reason = enable && (mcpError || platform.organizationResourceIssues(id, 'enable').join('；'))
    ElMessage.warning(reason || (enable ? '无法启用，请检查插件及所需依赖是否可用。' : '无法停用，请检查操作权限。'))
    return
  }
  ElMessage.success(`已${enable ? '启用' : '停用'}「${name}」`)
}

async function confirmDeletion() {
  const { id, name, manage, application } = props
  const issue = application ? platform.capabilityRemovalIssue(id) : platform.resourceRemovalIssue(id)
  if (issue) {
    const upgrade = application && platform.needsAuthorizationUpgrade(id)
    if (upgrade || !platform.canDistributeResource(id)) {
      const message = issue + (upgrade ? '请先升级授权版本，再管理授权范围。' : '')
      await ElMessageBox.alert(message, '无法删除', { type: 'warning', confirmButtonText: '知道了' }).catch(() => {})
      return
    }
    try {
      await ElMessageBox.confirm(issue, '无法删除', { type: 'warning', confirmButtonText: '管理授权', cancelButtonText: '取消' })
      manage()
    } catch { /* 取消后保留资源和授权。 */ }
    return
  }
  const target = platform.sharingTarget(id)
  if (target?.kind === 'assistant' || target?.kind === 'knowledge') {
    emit('verifyName', { id, name })
    return
  }
  if (!application) {
    const impact = target?.kind === 'connector' ? '对应的连接器实例和接入配置将一并删除，来源插件会保留。'
      : target?.kind === 'model' ? '模型将从目录移除，已选用该模型的会话需要重新选模。历史消息会保留。'
        : '资源将从目录移除，已有引用将无法继续使用。'
    try {
      await ElMessageBox.confirm(impact, `确认删除「${name}」？`, {
        type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消', confirmButtonClass: 'el-button--danger',
      })
    } catch { return }
    if (management.remove(id)) ElMessage.success(`已删除「${name}」`)
    else ElMessage.warning(platform.resourceRemovalIssue(id) || '删除未生效，请核对资源状态和管理权限。')
    return
  }
  const source = platform.sourceBundleFor(id)
  const directory = platform.agentDirectories.find(item => item.extensionId === id)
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
