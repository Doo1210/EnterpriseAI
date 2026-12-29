<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useResourceManagementStore } from '@/stores/resourceManagement'
import { portalAuthorizedCount, resourceCardStatus } from '@/resourceCard'
import { useRoute, useRouter } from 'vue-router'
import { Plus } from 'lucide-vue-next'
import { matchesProject, useDevelopmentPlugins } from '@/useDevelopmentPlugins'
import DevelopmentPluginCard from '@/components/DevelopmentPluginCard.vue'
import AssistantCard from '@/components/AssistantCard.vue'
import AssistantCardAction from '@/components/AssistantCardAction.vue'
import ResourcePermissionDialog from '@/components/ResourcePermissionDialog.vue'
import AssetCatalog from '@/components/AssetCatalog.vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import McpServiceDialog from '@/components/McpServiceDialog.vue'
import ConnectorCredentialDialog from '@/components/ConnectorCredentialDialog.vue'
import ConnectorActivationPrompt from '@/components/ConnectorActivationPrompt.vue'
import { useConnectorActivation } from '@/useConnectorActivation'
import PortalEntrySwitch from '@/components/PortalEntrySwitch.vue'
import { useConnectorAccountsStore } from '@/stores/connectorAccounts'
import { useMcpDialog } from '@/useMcpDialog'
import { pluginMenuNames } from '@/extensionCatalog'
import { assetCatalogTab, isAssetDiscovery, resourceLibraryLocation } from '@/resourceNavigation'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { usePlatformStore } from '@/stores/platform'

const props = defineProps<{ mcpOnly?: boolean }>()
const platform = usePlatformStore()
const access = useAssetAccessStore()
const management = useResourceManagementStore()
const route = useRoute()
const router = useRouter()
const title = computed(() => props.mcpOnly ? 'MCP' : pluginMenuNames.连接器)
const mcpTab = computed(() => props.mcpOnly ? assetCatalogTab('MCP', route.query) : '')
const importingMcp = ref(false)
const credentialId = ref('')
const accounts = useConnectorAccountsStore()
const { detail, prompt, toggle, dismiss, connect } = useConnectorActivation()
const services = computed(() => props.mcpOnly ? access.mcpDirectory.filter(item => !item.suspended) : [])
const { selected, editing, open, close } = useMcpDialog(services, 'portal')
const permissionId = ref('')
const permissionsOpen = ref(false)
const discover = computed(() => !props.mcpOnly && isAssetDiscovery(route.query))
const search = computed({
  get: () => typeof route.query.q === 'string' ? route.query.q : '',
  set: (value: string) => { void router.replace({ query: { ...route.query, q: value || undefined } }) },
})
const matches = (name: string, description: string, importLabel: string) =>
  `${name} ${description} ${importLabel}`.toLowerCase().includes(search.value.trim().toLowerCase())
const visibleConnectors = computed(() => (props.mcpOnly ? access.mcpDirectory : access.connectorDirectory)
  .filter(item => matches(item.name, item.description, item.importLabel)
    && (mcpTab.value !== 'mine' || item.owned) && (mcpTab.value !== 'shared' || !item.owned))
  .map(item => ({ ...item, memberCredential: item.type === 'MCP' && !item.personal && !item.suspended && needsMemberCredential(item.id),
    account: item.type !== 'MCP' ? accounts.inspect(item.id) : undefined })))
watch([() => platform.currentUser.id, mcpTab], () => {
  permissionsOpen.value = false
  credentialId.value = ''
})

function needsMemberCredential(id: string) {
  return access.connectorConnections(id)[0]?.credentialMode === 'member'
}

function shareMcp(id: string) {
  if (!platform.canShareInPortal(id)) return
  permissionId.value = id
  permissionsOpen.value = true
}

async function removeMcp({ id, name, owned, personal }: typeof access.mcpDirectory[number]) {
  const memberId = platform.currentUser.id
  const verb = owned ? '删除' : '移除'
  const message = owned
    ? `删除「${name}」将清除个人接入配置和凭据，并撤回全部授权。所有引用此服务的助理都将无法再调用它。`
    : `移除「${name}」后，你将无法再查看或调用此服务。${personal ? '' : '该服务也会从你的连接插件列表移除。'}原服务和其他成员的授权将保留。`
  try {
    await ElMessageBox.confirm(message, `${verb} MCP 服务`, { type: 'warning', confirmButtonType: 'danger', confirmButtonText: verb, cancelButtonText: '取消' })
  } catch {
    return
  }
  const ok = props.mcpOnly && platform.currentUser.id === memberId
    && (owned ? platform.deletePersonalMcp(id) : platform.dismissSharedMcp(id))
  if (ok) ElMessage.success(owned ? '已删除 MCP 服务' : '已从「资源」移除')
  else ElMessage.error(`未能${verb} MCP 服务，请核对当前权限。`)
}

function showImportedMcp() {
  void router.replace(resourceLibraryLocation({ type: 'MCP', tab: 'mine' }, 'MCP'))
}
const plugins = useDevelopmentPlugins()
const debugging = computed(() => plugins.value.filter(p => !props.mcpOnly && !discover.value && p.debugType === 'connector'
  && matchesProject(p, search.value)))
</script>

<template>
  <AssetCatalog v-model:search="search" :type="mcpOnly ? 'MCP' : '连接器'" :discover="discover" :search-label="`搜索${title}`" :count="visibleConnectors.length + debugging.length">
    <template v-if="mcpOnly" #actions>
      <el-button type="primary" :icon="Plus" @click="importingMcp = true">导入 MCP 服务</el-button>
    </template>
    <template #default="{ paging }">
      <div v-if="visibleConnectors.length || debugging.length" :ref="paging.bind" class="page-body asset-grid list-scroll">
        <DevelopmentPluginCard v-for="project in paging.slice(debugging)" :key="'debug:'+project.id" :project="project" />
        <AssistantCard v-for="item in paging.slice(visibleConnectors, debugging.length)" :key="item.id" :compact="!mcpOnly"
          :name="item.name" :description="item.description"
          :detail="!mcpOnly ? detail(item.id) : undefined"
          :opens-dialog="mcpOnly && !item.suspended" @open="open(item.id)"
          :kind="mcpOnly ? 'MCP' : '连接器'" :connector-id="item.id"
          :status="item.suspended ? '已停用' : !item.account && item.unavailableReason ? resourceCardStatus(access.connectorConnections(item.id)[0]?.status) : undefined"
          :current-version="mcpOnly ? undefined : management.portalCardVersion(item)"
          :metadata="mcpOnly ? access.mcpToolLabel(item.id, item.tools.length) : undefined"
          :grant="item.grant" :authorized-count="portalAuthorizedCount(item.authorizedCount)"
          :unavailable-reason="item.account ? undefined : item.unavailableReason">
          <template v-if="!mcpOnly && item.account?.enabled && item.account.provider" #status>
            <span class="account-status" :class="{ connected: item.account.connected && !item.account.pending }">
              {{ item.account.status }}
            </span>
          </template>
          <template v-if="!mcpOnly && item.type !== 'MCP'" #switch>
            <PortalEntrySwitch :label="item.name + pluginMenuNames.连接器" :enabled="!!item.account?.enabled"
              :disabled="!item.account" @change="toggle(item.id, $event)" />
          </template>
          <template v-if="mcpOnly || item.memberCredential" #more>
            <el-dropdown-item v-if="item.memberCredential" @click="credentialId = item.id">{{ platform.connectorAccess(item.id).hasCredential ? '更新本人凭据' : '绑定本人凭据' }}</el-dropdown-item>
            <el-dropdown-item class="danger-action" v-if="mcpOnly" :divided="item.memberCredential"
              @click="removeMcp(item)">{{ item.owned ? '删除' : '移除' }}</el-dropdown-item>
          </template>
          <template v-if="mcpOnly && item.owned" #actions>
            <AssistantCardAction kind="edit" text="编辑" label="编辑 MCP 服务" :name="item.name" @click="open(item.id, true)" />
            <AssistantCardAction kind="grant" :name="item.name" @click="shareMcp(item.id)" />
          </template>
        </AssistantCard>
      </div>
      <el-empty v-else class="asset-empty" :description="search.trim() ? `没有符合搜索条件的${title}` : `暂无可用${title}`" :image-size="80" />
    </template>
  </AssetCatalog>
  <ConnectorActivationPrompt v-if="prompt" :view="prompt" @dismiss="dismiss" @connect="connect" />
  <McpServiceDialog v-if="selected" :key="selected.id" :scope="editing && selected.owned ? 'personal' : 'readonly'"
    :service="selected" @close="close" />
  <McpServiceDialog v-if="mcpOnly && importingMcp" scope="personal" @close="importingMcp = false" @imported="showImportedMcp" />
  <ConnectorCredentialDialog v-if="credentialId && needsMemberCredential(credentialId)" :model-value="true" :resource-id="credentialId"
    @update:model-value="value => { if (!value) credentialId = '' }" />
  <ResourcePermissionDialog v-if="mcpOnly && permissionId" v-model:open="permissionsOpen" :resource-id="permissionId" via="portal" />
</template>

<style scoped>
.account-status { padding: 2px 6px; border-radius: 5px; font-size: 12px; font-weight: 550; line-height: 16px; white-space: nowrap; background: var(--surface-muted); color: var(--muted); }
.account-status.connected { background: #e9f6f0; color: #17674d; }
</style>
