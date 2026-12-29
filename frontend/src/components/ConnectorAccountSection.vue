<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { CheckCircle2, CircleAlert, ExternalLink, LoaderCircle } from 'lucide-vue-next'
import AssetDialog from './AssetDialog.vue'
import ConnectorAuthorizationPage from '@/views/ConnectorAuthorizationPage.vue'
import { useConnectorAccountsStore, type ConnectorView } from '@/stores/connectorAccounts'
import { useConnectorAuthorization } from '@/stores/connectorAuthorization'
import { usePlatformStore } from '@/stores/platform'

const props = defineProps<{ view: ConnectorView }>()
const accounts = useConnectorAccountsStore()
const authorization = useConnectorAuthorization()
const platform = usePlatformStore()
const confirm = ref<'logout' | 'app' | 'bot'>()
const id = computed(() => props.view.connection.id)
const name = computed(() => props.view.connection.name)
const linking = computed(() => props.view.pending?.operation === 'link')
const provider = computed(() => props.view.provider)
const gap = computed(() => /^[A-Za-z]/.test(name.value) ? ' ' : '')
const connectLabel = computed(() => '连接' + gap.value + name.value)
const connectionHint = computed(() => {
  switch (provider.value) {
    case 'wecom': return '桌面端与企业微信命令行工具 wecom-cli 共用授权。关闭连接插件会保留机器人绑定。'
    case 'feishu': return '桌面端与飞书命令行工具共用账号。关闭连接插件会保留应用关联和登录状态。'
    case 'dingtalk': return '桌面端与钉钉命令行工具 dws 共用账号。关闭连接插件会保留登录状态。'
    case 'meeting': return '桌面端与腾讯会议命令行工具 tmeet 共用账号。关闭连接插件会保留登录状态。'
    default: return '桌面端需在运行 DSH 的电脑上通过浏览器授权。此处仅模拟授权流程，关闭连接插件会保留授权。'
  }
})
const instructions = computed(() => {
  const { pending, app, connected, status, identity, prerequisite } = props.view
  if (prerequisite) return pending ? '正在准备' + prerequisite + '…' : prerequisite + '尚未就绪。请重试，完成后再连接账号。'
  if (pending?.operation === 'check') return '正在检查插件依赖和账号状态…'
  if (pending) {
    if (provider.value === 'dingtalk') return '在钉钉页面扫码确认。若组织未开放 CLI 访问，可在授权页向管理员申请。'
    if (linking.value) return '在飞书页面新建或选择应用。关联完成后，还需单独登录飞书。'
    if (provider.value === 'wecom') return '使用企业微信扫描授权页上的二维码，确认绑定机器人。'
    return '请在授权页核对账号和可访问的内容，确认后回到这里。'
  }
  if (status === '暂不可用') return '服务暂时无法连接。重试会重新检查连接，并保留已有授权。'
  if (status === '需重新连接') return '本人授权已过期，请重新连接后继续使用。'
  if (connected) return (provider.value === 'wecom' ? '当前机器人' : '当前账号') + ' · ' + identity
  if (provider.value === 'feishu') return app ? '已关联应用，请登录飞书以完成连接。' : '先新建或选择已有的飞书应用，完成关联后再登录飞书账号。'
  if (provider.value === 'wecom') return '使用企业微信扫码绑定机器人。完成后，助理可在机器人获准的范围内操作。'
  if (provider.value === 'dingtalk') return '使用已加入组织的钉钉账号登录。组织管理员需在钉钉开发者后台开启 CLI 访问，未开启时可在授权页申请。'
  if (provider.value === 'meeting') return '登录腾讯会议账号后，可在对话中使用会议、录制、纪要和会议报告。'
  return '请在浏览器中授权' + gap.value + name.value + '。助理只能使用你允许访问的内容。'
})
const action = computed(() => {
  if (props.view.error || props.view.status === '暂不可用') return '重试'
  if (props.view.status === '需重新连接') return '重新连接'
  if (provider.value === 'feishu') return props.view.app ? '登录飞书账号' : '关联飞书应用'
  if (provider.value === 'wecom') return props.view.connected ? '更换机器人' : '连接企业微信'
  if (props.view.connected) return provider.value === 'oauth' ? '重新授权' : '登录其他组织'
  return connectLabel.value
})
const confirmText = computed<[string, string]>(() => {
  if (confirm.value === 'app') return ['更换应用', '关联新应用后，原应用和登录信息会被替换，需要重新登录飞书。']
  if (confirm.value === 'bot') return ['更换机器人', '扫码成功后，新机器人将替换当前绑定。取消或授权失败会保留当前机器人。']
  return ['退出登录', '退出后，使用本人身份的助理将无法再调用此连接插件。' +
    (provider.value === 'oauth' ? '仅清除个人 dsh 保存的授权，第三方平台上的授权仍保留。' : '与此插件共用登录信息的命令行也会退出。')]
})
const heading = computed(() => provider.value === 'wecom' ? '企业微信授权' : name.value + gap.value + '账号')
const pageLabel = computed(() => {
  switch (provider.value) {
    case 'feishu': return '打开飞书页面'
    case 'wecom': return '打开扫码页面'
    case 'meeting': return '打开腾讯会议页面'
    default: return '打开授权页面'
  }
})
const progress = computed(() => {
  const { pending, status } = props.view
  if (pending?.operation === 'check') return '正在检查连接'
  if (!pending) return status
  if (provider.value === 'feishu') return linking.value ? '第 1 步 · 关联飞书应用' : '第 2 步 · 登录飞书账号'
  if (provider.value === 'wecom') return '等待扫码授权'
  if (provider.value === 'dingtalk') return '等待在钉钉页面授权'
  return '等待在浏览器中授权'
})
function connect() {
  if (props.view.status === '暂不可用') accounts.retry(id.value)
  else if (provider.value === 'wecom' && props.view.connected) confirm.value = 'bot'
  else authorization.begin(id.value)
}
function proceed() {
  const choice = confirm.value
  confirm.value = undefined
  if (choice === 'logout') {
    if (accounts.signOut(id.value)) ElMessage.success('已退出登录')
  } else if (choice) authorization.begin(id.value, choice === 'app' ? 'link' : 'login')
}
</script>

<template>
  <section class="connector-account" :aria-label="heading">
    <h3>{{ heading }}</h3>
    <div class="account-row">
      <strong role="status">
        <LoaderCircle v-if="view.pending" class="spinning" :size="17" />
        <CheckCircle2 v-else-if="view.connected" class="success" :size="17" />
        <CircleAlert v-else :size="17" />
        {{ progress }}
      </strong>
      <div class="actions">
        <template v-if="view.pending">
          <el-button v-if="view.pending.operation !== 'check'" type="primary" :icon="ExternalLink"
            @click="authorization.open(id)">{{ pageLabel }}</el-button>
          <el-button v-if="view.pending.operation !== 'check' || view.prerequisite" @click="accounts.cancel(id, view.pending.id)">
            {{ view.pending.operation === 'check' ? '取消准备' : '取消' }}
          </el-button>
        </template>
        <template v-else>
          <el-button v-if="!view.connected || provider === 'wecom' || provider === 'oauth' || provider === 'dingtalk'"
            :type="view.connected ? 'default' : 'primary'" @click="connect">{{ action }}</el-button>
          <el-button v-if="view.connected && provider !== 'wecom'" @click="confirm = 'logout'">退出登录</el-button>
        </template>
      </div>
    </div>
    <p>{{ instructions }}</p>
    <div v-if="view.app && !view.pending" class="linked-app">
      <span>已关联 · {{ view.app }}</span>
      <el-button link type="primary" @click="confirm = 'app'">更换应用</el-button>
    </div>
    <p v-if="view.error" class="failure" role="alert">{{ view.error }}</p>
    <p class="note">{{ connectionHint }}</p>
    <template v-if="view.pending && authorization.blocked.get(id) === view.pending.id">
      <p role="alert">浏览器未打开新标签页，可在下方继续模拟授权。</p>
      <ConnectorAuthorizationPage :key="view.pending.id" :view="view" :member="platform.currentUser.name"
        @finish="(result, alternate) => authorization.finish(id, view.pending!.id, result, alternate)" />
    </template>
    <AssetDialog v-if="confirm" compact :model-value="true" type="连接器" :title="confirmText[0]"
      @update:model-value="confirm = undefined">
      <p class="asset-dialog-description">{{ confirmText[1] }}</p>
      <template #footer>
        <el-button @click="confirm = undefined">取消</el-button>
        <el-button type="danger" @click="proceed">确认{{ confirmText[0] }}</el-button>
      </template>
    </AssetDialog>
  </section>
</template>

<style scoped>
.connector-account { display: grid; gap: 12px; min-width: 0; grid-template-columns: minmax(0, 1fr); }
h3, p { margin: 0; }
h3 { font-size: 16px; font-weight: 620; }
.account-row, .actions, .linked-app, strong { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.account-row { justify-content: space-between; }
.actions .el-button { margin: 0; }
strong { gap: 7px; font-weight: 560; }
strong svg { color: var(--muted); }
strong .success { color: #178465; }
p, .linked-app { color: var(--text-secondary); line-height: 1.65; }
.note { color: var(--muted); font-size: 13px; }
.failure { color: var(--el-color-danger); }
.demo-authorization { min-height: auto; padding: 12px; border-radius: 12px; }
@media (prefers-reduced-motion: no-preference) {
  .spinning { animation: spin 1.1s linear infinite; }
}
@keyframes spin { to { transform: rotate(360deg); } }
</style>
