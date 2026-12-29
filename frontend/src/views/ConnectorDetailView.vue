<script setup lang="ts">
import { pluginMenuNames } from '@/extensionCatalog'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { MessageSquareText } from 'lucide-vue-next'
import PageHeader from '@/components/PageHeader.vue'
import ResourceCardIcon from '@/components/ResourceCardIcon.vue'
import PortalEntrySwitch from '@/components/PortalEntrySwitch.vue'
import ConnectorActivationPrompt from '@/components/ConnectorActivationPrompt.vue'
import ConnectorAccountSection from '@/components/ConnectorAccountSection.vue'
import ConnectorCredentialDialog from '@/components/ConnectorCredentialDialog.vue'
import { useConnectorActivation } from '@/useConnectorActivation'
import { useConnectorAccountsStore } from '@/stores/connectorAccounts'
import { useAssetAccessStore } from '@/stores/assetAccess'
import { useResourceManagementStore } from '@/stores/resourceManagement'

const route = useRoute()
const access = useAssetAccessStore()
const accounts = useConnectorAccountsStore()
const management = useResourceManagementStore()
const { toggle, prompt, dismiss, connect } = useConnectorActivation()
const parent = computed(() => ({ label: pluginMenuNames.连接器, to: { name: 'asset-connectors', query: { q: route.query.q } } }))
// 使用资源目录实际对成员开放的目录，避免直接访问地址时暴露未授权的实例或组织接入信息。
const item = computed(() => access.connectorDirectory.find(entry => entry.id === route.params.id))
const view = computed(() => item.value && accounts.inspect(item.value.id))
const version = computed(() => item.value && management.portalCardVersion(item.value))
const status = computed(() => {
  if (item.value?.suspended) return '已停用'
  if (item.value?.type === 'MCP') return item.value.unavailableReason ? '暂不可用' : '组织接入'
  if (!view.value) return '暂不可用'
  if (!view.value.enabled) return '已关闭'
  if (!view.value.provider) return '已开启'
  return view.value.status
})
const examples: Record<string, string> = {
  'connection-demo-feishu': '帮我把今天的会议纪要整理成飞书文档，并列出需要跟进的事项。',
  'connection-demo-wecom': '查一下企业微信里我今天的日程和待办，按时间顺序列出来。',
  'connection-demo-dingtalk': '查看我在钉钉上本周到期的待办，按项目分组。',
  'connection-demo-tencent-meeting': '根据上次项目例会的会议纪要，整理出负责人和截止日期。',
  'connection-demo-notion': '在 Notion 中查找本季度的项目计划，汇总还没完成的里程碑。',
  'connection-demo-tencent-docs': '从腾讯文档中找到本月的部门周报，汇总各组进展。',
  'connection-demo-linear': '列出 Linear 中分配给我的高优先级任务，标出已逾期的事项。',
}
</script>

<template>
  <section class="page-surface page-with-control-inset connector-detail" aria-label="连接插件详情">
    <PageHeader :title="item?.name ?? '连接插件详情'" :parent="parent" />
    <el-empty v-if="!item" description="此连接插件已移除或你没有访问权限" :image-size="80" />
    <div v-else class="page-body">
      <div class="connector-content">
        <header class="overview">
          <ResourceCardIcon kind="连接器" :connector-id="item.id" />
          <div class="identity">
            <div class="headline">
              <h2>{{ item.name }}</h2>
              <span v-if="version" class="version">v{{ version }}</span>
              <span class="state" :class="{ ready: view?.enabled && view.connected && !view.pending }">{{ status }}</span>
            </div>
            <p>{{ item.description }}</p>
          </div>
          <PortalEntrySwitch v-if="item.type !== 'MCP'" :enabled="!!view?.enabled" :disabled="!view"
            :label="item.name + pluginMenuNames.连接器" @change="toggle(item.id, $event)" />
        </header>

        <section v-if="item.type === 'MCP'" class="detail-block">
          <h3>企业服务</h3>
          <p>{{ item.unavailableReason || '由企业统一管理接入和授权，可在「资源 → MCP」查阅工具清单。' }}</p>
        </section>
        <section v-else-if="!view" class="detail-block">
          <h3>使用状态</h3>
          <p>{{ item.unavailableReason || '连接插件暂不可用，请联系管理员。' }}</p>
        </section>
        <template v-else-if="view.enabled">
          <section v-if="view.provider === 'credential'" class="detail-block">
            <h3>本人凭据</h3>
            <ConnectorCredentialDialog :key="view.key" inline :model-value="true" :resource-id="item.id" />
          </section>
          <ConnectorAccountSection v-else-if="view.provider" :key="view.key" class="detail-block" :view="view" />
          <section v-else class="detail-block">
            <h3>组织接入</h3>
            <p>连接由企业统一管理，无需单独登录。可在助理配置中选择使用此连接插件。</p>
          </section>
        </template>
        <p v-else class="off-note">{{ view.provider ? '开启连接插件后可查看和管理个人认证。' : '开启后可在助理配置中使用此连接插件。' }}关闭会保留已有授权和助理设置。</p>

        <section v-if="examples[item.id]" class="detail-block">
          <h3>对话示例</h3>
          <p class="example"><MessageSquareText :size="18" aria-hidden="true" />{{ examples[item.id] }}</p>
        </section>
        <section v-else-if="item.type !== 'MCP' && view && item.tools.length" class="detail-block">
          <h3>支持的操作</h3>
          <div v-for="[title, text] in item.tools" :key="title" class="operation">
            <strong>{{ title }}</strong><span>{{ text }}</span>
          </div>
        </section>
        <section class="detail-block">
          <h3>来源信息</h3>
          <dl>
            <div><dt>接入类型</dt><dd>{{ item.categoryLabel }}</dd></div>
            <div><dt>授权方</dt><dd>{{ item.grant?.authorizationLabel || '企业组织' }}</dd></div>
            <div v-if="version"><dt>当前版本</dt><dd>v{{ version }}</dd></div>
          </dl>
        </section>
      </div>
    </div>
    <ConnectorActivationPrompt v-if="prompt" :view="prompt" @dismiss="dismiss" @connect="connect" />
  </section>
</template>

<style scoped>
.connector-detail { background: var(--surface); }
.connector-content { max-width: 900px; margin: 0 auto; padding: clamp(8px, 3cqi, 40px) 0 42px; overflow-wrap: anywhere; }
.overview, .headline, .example, .operation { display: flex; align-items: center; gap: 12px; }
.overview { align-items: flex-start; gap: 18px; padding-bottom: 26px; }
.overview .resource-card-icon { --card-tint: #e9f5f7; --card-ink: #14627a; width: 60px; height: 60px; border-radius: 15px; }
.overview :deep(.resource-card-icon svg) { width: 31px; height: 31px; }
.identity { min-width: 0; flex: 1; }
.headline { flex-wrap: wrap; gap: 6px 10px; margin-bottom: 7px; }
h2, h3, p, dl, dd { margin: 0; }
h2 { font-size: 22px; font-weight: 660; }
h3 { font-size: 16px; margin-bottom: 15px; font-weight: 620; }
.version, dt { color: var(--muted); font-size: 13px; }
.state { padding: 3px 8px; color: var(--text-secondary); background: var(--surface-muted); font-size: 12px; border-radius: 6px; }
.state.ready { color: #17674d; background: #e9f6f0; }
p, .operation span { color: var(--text-secondary); line-height: 1.65; }
.detail-block { padding-block: 26px; border-top: 1px solid var(--line); }
.example, .off-note { background: var(--surface-muted); border-radius: 10px; padding: 14px 16px; }
.example { align-items: flex-start; }
.example svg { color: var(--muted); margin-top: 3px; flex: none; }
.off-note { margin-bottom: 24px; }
.operation { flex-wrap: wrap; gap: 4px 20px; margin-top: 10px; }
.operation strong { font-weight: 550; }
dl { display: grid; gap: 12px; }
dl > div { display: grid; grid-template-columns: 100px 1fr; align-items: baseline; }
@container (max-width: 560px) {
  .overview { gap: 10px; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; }
  .identity { display: contents; }
  .overview .resource-card-icon { width: 40px; height: 40px; border-radius: 10px; }
  .overview :deep(.resource-card-icon svg) { width: 22px; height: 22px; }
  .headline { margin: 0; gap: 4px 6px; }
  h2 { font-size: 18px; }
  .overview p { grid-column: 1 / -1; grid-row: 2; }
  .detail-block { padding-block: 20px; }
}
</style>
