<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, ElRadio, ElRadioGroup } from 'element-plus'
import { Plus, X } from 'lucide-vue-next'
import FilterTabs from '@/components/FilterTabs.vue'
import McpToolList from '@/components/McpToolList.vue'
import type { ConnectorTool } from '@/connectorTools'
import { hasMcpGrant, mcpConnectionChanged, mcpEditJson, mcpEnvironment, mcpImportCredential, mcpImportIssue, mcpLocalConfig, mcpSecretMask,
  mcpTransportLabels, oauthBinding, parseMcpImport, retainsMcpToken, sensitiveMcpKey, simulateMcpConnectionTest, uniqueMcpName,
  type McpEditDraft, type McpImportMode, type McpKeyValue, type McpTransport } from '@/mcpConnection'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { importedMcpTools, mcpServiceDescription } from '@/stores/mcpCatalogSample'
import { usePlatformStore } from '@/stores/platform'
import { useAssetAccessStore } from '@/stores/assetAccess'

const props = defineProps<{
  scope: 'personal' | 'organization' | 'readonly'
  service?: { id: string; name: string; tools: ConnectorTool[] }
}>()
const emit = defineEmits<{ close: []; imported: [name: string] }>()
const admin = useOrganizationAdminStore()
const platform = usePlatformStore()
const access = useAssetAccessStore()
const toolNotice = computed(() => props.service && access.mcpToolNotice(props.service.id))
const viewing = computed(() => props.scope === 'readonly')
const editing = computed(() => !!props.service && !viewing.value)
const organization = computed(() => props.scope === 'organization')
const connections = computed(() => organization.value ? admin.connections : platform.myMcpConnections)
const connection = computed(() => {
  if (!editing.value || (organization.value && !admin.canVisitAdmin('admin-mcp'))) return
  return connections.value.find(item => item.id === props.service?.id && item.type === 'MCP')
})
const saved = connection.value
const savedAuth = saved?.credentialMode ?? 'none'
const config = saved?.mcpConfig
const stdio = config?.transport === 'stdio' ? config : undefined
const remote = config?.transport !== 'stdio' ? config : undefined
const argList = ref<HTMLElement>()
const valueList = ref<HTMLElement>()
let nextRowId = 0
const valueRow = (row: McpKeyValue) => ({ ...row, rowId: nextRowId++ })
const argRow = (value: string) => ({ value, rowId: nextRowId++ })
const importMode = ref<McpImportMode>(saved?.mcpImportMode ?? 'manual')
const importModes = [{ value: 'manual', label: '手动添加' }, { value: 'paste', label: '粘贴配置' }] as const
const pasted = ref(saved && importMode.value === 'paste' ? mcpEditJson(saved) : '')
const pastedConfig = computed(() => {
  if (!pasted.value.trim()) return { error: new Error('请粘贴服务配置 JSON。') }
  try {
    return { draft: parseMcpImport(pasted.value, connection.value) }
  } catch (error) {
    return { error }
  }
})
const enteredName = ref(saved?.name)
const serviceName = computed({
  get: () => enteredName.value ?? pastedConfig.value.draft?.name.trim() ?? '',
  set: (value: string) => { enteredName.value = value },
})
const enteredDescription = ref(saved && mcpServiceDescription(saved))
const serviceDescription = computed({
  get: () => enteredDescription.value ?? pastedConfig.value.draft?.description ?? '',
  set: (value: string) => { enteredDescription.value = value },
})
const manual = ref({
  transport: (config?.transport ?? 'http') as McpTransport, endpoint: saved?.endpoint ?? '',
  command: stdio?.command ?? '', args: stdio?.args.map(argRow) ?? [],
  env: stdio ? mcpEnvironment(stdio).map(valueRow) : [],
  // 编辑旧服务时保留原认证，直到用户明确选择新的方式。
  auth: savedAuth === 'environment' || savedAuth === 'member' ? undefined : savedAuth, token: '',
  clientId: remote?.oauth?.clientId ?? '', scope: remote?.oauth?.scope ?? '',
  headers: (remote?.headers ?? []).map(valueRow),
})
const local = computed(() => manual.value.transport === 'stdio')
const rowLabel = computed(() => local.value ? '环境变量' : '请求头')
const valueRows = computed(() => local.value ? manual.value.env : manual.value.headers)
const error = ref('')
const testAction = ref<HTMLElement>()
const result = ref<ReturnType<typeof simulateMcpConnectionTest>>()
const preview = ref<{ name: string; duplicate: boolean; transport: string; target: string; variables: boolean; auth?: string; headers?: string }>()
const grantedBinding = ref<string>()
const retryListing = ref(false)
const keptPrevious = ref(false)
const activeDraft = computed(() => importMode.value === 'paste' ? pastedConfig.value.draft : manualDraft())
const oauthDraft = computed(() => activeDraft.value?.credentialMode === 'oauth' ? activeDraft.value : undefined)
const needsAuthorization = computed(() => !!oauthDraft.value && !hasMcpGrant(oauthDraft.value, connection.value)
  && grantedBinding.value !== oauthBinding(oauthDraft.value))
const savingEnabledBlocked = computed(() => result.value?.status === '异常' || needsAuthorization.value)
const canRetry = computed(() => {
  const check = result.value ?? (connection.value && activeDraft.value && !mcpConnectionChanged(connection.value, activeDraft.value)
    ? connection.value.checks?.[0] : undefined)
  return check?.issue === 'list' || check?.tools === 'stale' || check?.issue === 'connect'
})
const checkLabel = computed(() => {
  if (result.value?.issue === 'authorization') return '待授权'
  if (result.value?.issue === 'list') return '获取工具失败'
  if (result.value?.tools === 'stale') return '刷新失败'
  return result.value?.status === '异常' ? '检测失败' : '检测通过'
})
const testedTools = computed(() => {
  if (error.value || result.value?.status !== '正常') return
  if (result.value.tools === 'empty') return []
  const tools = props.service?.tools.length ? props.service.tools : importedMcpTools
  return result.value.tools === 'partial' ? tools.slice(0, 1) : tools
})
const offerActivation = computed(() => organization.value && !editing.value)
const dateTime = new Intl.DateTimeFormat('zh-CN', { timeStyle: 'medium' })
const checkedTime = computed(() => result.value ? dateTime.format(new Date(result.value.at)) : '')
const keepToken = computed(() => !!connection.value && retainsMcpToken(connection.value, manualDraft()))
const endpointChanged = computed(() => !!connection.value && connection.value.endpoint !== manual.value.endpoint.trim())
const targetChanged = computed(() => local.value ? stdio?.command !== manual.value.command.trim() : endpointChanged.value)

async function addArgument() {
  manual.value.args.push(argRow(''))
  await nextTick()
  argList.value?.lastElementChild?.querySelector('input')?.focus()
}

async function addValueRow() {
  valueRows.value.push(valueRow({ key: '', value: '', secret: false }))
  await nextTick()
  valueList.value?.lastElementChild?.querySelector('input')?.focus()
}

function changeSecret(row: McpKeyValue, secret: boolean) {
  row.secret = secret
  if (!secret) {
    row.value = ''
    row.ref = undefined
  }
}

function changeKey(row: McpKeyValue, key: string) {
  row.key = key
  if (sensitiveMcpKey(key)) row.secret = true
}

watch([manual, pasted, enteredName], clearTest, { deep: true, flush: 'sync' })
watch(importMode, clearTest)
watch(result, current => {
  if (current) testAction.value?.scrollIntoView({ block: 'start' })
}, { flush: 'post' })
function clearTest() {
  error.value = ''
  retryListing.value = false
  keptPrevious.value = false
  result.value = undefined
  preview.value = undefined
}
watch([() => manual.value.auth, () => manual.value.transport], () => {
  manual.value.token = ''
})
watch(() => platform.currentUser.id, () => emit('close'))
watch(connection, current => { if (editing.value && !current) emit('close') })

function manualDraft(): McpEditDraft {
  const name = serviceName.value
  const { transport, endpoint, command, args, token, auth, clientId, scope } = manual.value
  const rows = valueRows.value.map(({ key, value, secret, ref }) => ({ key: key.trim(), value, secret, ref }))
  if (transport === 'stdio') return { name, endpoint: '', credentialMode: 'none',
    mcpConfig: mcpLocalConfig(command, args.map(arg => arg.value), rows, stdio?.cwd ?? '') }
  const oauth = auth === 'oauth' ? { clientId: clientId.trim() || undefined, scope: scope.trim() || undefined } : undefined
  return { name, endpoint: endpoint.trim(), mcpConfig: { transport, oauth, headers: rows }, credentialMode: auth ?? savedAuth,
    credentialValue: auth === 'organization' ? token.trim() : undefined }
}

function pastedDraft(): McpEditDraft {
  const { draft, error } = pastedConfig.value
  if (!draft) throw error
  return { ...draft, name: serviceName.value }
}

function currentDraft() {
  try {
    const draft = importMode.value === 'paste' ? pastedDraft() : manualDraft()
    draft.description = serviceDescription.value.trim()
    draft.oauthGranted = !!grantedBinding.value && grantedBinding.value === oauthBinding(draft)
    draft.retryListing = retryListing.value
    const issue = mcpImportIssue(draft, connection.value)
    if (issue) throw new Error(issue)
    if (editing.value && connections.value.some(item => item.id !== props.service?.id
      && item.name.toLocaleLowerCase() === draft.name.trim().toLocaleLowerCase())) throw new Error('服务名称已使用，请更换名称。')
    return draft
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '无法读取 MCP 服务配置。'
  }
}

async function authorize() {
  const draft = currentDraft()
  if (!draft || draft.credentialMode !== 'oauth' || draft.mcpConfig.transport === 'stdio') return
  const binding = oauthBinding(draft)
  const scope = draft.mcpConfig.oauth?.scope
  const accepted = await ElMessageBox.confirm(
    `确认授权「${draft.name}」访问 ${draft.endpoint}？${scope ? '申请的权限为 ' + scope + '。' : ''}`,
    'OAuth 授权', { confirmButtonText: '确认授权', cancelButtonText: '取消' },
  ).then(() => true, () => false)
  if (!accepted || !oauthDraft.value || binding !== oauthBinding(oauthDraft.value)) return
  grantedBinding.value = binding
  clearTest()
  test()
}

function test() {
  if (canRetry.value) retryListing.value = true
  const draft = currentDraft()
  if (!draft) return
  error.value = ''
  keptPrevious.value = false
  result.value = simulateMcpConnectionTest(draft, connection.value)
  if (importMode.value !== 'paste') return
  const name = editing.value ? draft.name.trim() : uniqueMcpName(draft.name, connections.value.map(item => item.name))
  const config = draft.mcpConfig
  preview.value = { name, duplicate: name !== draft.name.trim(), transport: mcpTransportLabels[config.transport],
    auth: config.transport === 'stdio' ? undefined : draft.credentialMode === 'oauth' ? 'OAuth' : draft.credentialMode === 'organization' ? 'Bearer Token' : '无需认证',
    headers: config.transport === 'stdio' ? undefined : config.headers?.map(row => row.key).join('、'),
    target: config.transport === 'stdio' ? config.command : draft.endpoint, variables: pasted.value.includes('${') }
}

function save(enabled = false) {
  if (viewing.value || (enabled && savingEnabledBlocked.value)) return
  const draft = currentDraft()
  if (!draft) return
  if (props.service) {
    if (connection.value?.status === '正常') {
      const check = simulateMcpConnectionTest(draft, connection.value)
      if (check.status === '异常') {
        error.value = ''
        result.value = check
        keptPrevious.value = true
        return
      }
    }
    if (draft.credentialValue && !mcpImportCredential(draft)) {
      error.value = '请输入有效凭据。'
      return
    }
    const id = props.service.id
    const success = connection.value && (organization.value ? admin.updateMcpConnection(id, draft, !!result.value)
      : platform.updatePersonalMcp(id, draft))
    if (!success) {
      error.value = '未能保存，请核对服务配置和当前账号的权限。'
      return
    }
    const current = connection.value
    if (current?.checks?.[0]?.tools === 'stale') ElMessage.warning(current.checks[0].message)
    else if (current?.lastError) ElMessage.warning('已保存，' + current.lastError)
    else ElMessage.success(current?.status === '待检测' ? '已保存，服务待检测' : '已保存 MCP 服务')
  } else {
    const { credentialMode } = draft
    if (credentialMode !== 'none' && credentialMode !== 'organization' && credentialMode !== 'oauth') return
    const imported = organization.value ? admin.importMcpConnection({ ...draft, credentialMode }, enabled, !!result.value)
      : platform.importPersonalMcp({ ...draft, credentialMode })
    if (!imported) {
      error.value = '未能保存，请核对服务配置和当前账号的权限。'
      return
    }
    if (imported.lastError) ElMessage.warning('已导入，' + imported.lastError)
    else ElMessage.success(`已导入 MCP 服务「${imported.name}」`)
    emit('imported', imported.name)
  }
  emit('close')
}
</script>

<template>
  <el-dialog :model-value="true" :title="viewing ? service?.name : editing ? '编辑 MCP 服务' : '导入 MCP 服务'"
    width="min(640px, calc(100vw - 24px))" align-center append-to-body class="organization-dialog mcp-dialog"
    :close-on-click-modal="viewing" @update:model-value="(value: boolean) => { if (!value) emit('close') }">
    <div v-if="viewing" class="mcp-import-body">
      <p v-if="toolNotice" role="status" class="mcp-notice">{{ toolNotice }}</p>
      <template v-if="service && (!toolNotice || service.tools.length)">
        <strong>工具列表（{{ service.tools.length }}）</strong>
        <McpToolList :tools="service.tools" />
      </template>
    </div>
    <div v-else-if="!editing || connection" class="mcp-import-body">
      <FilterTabs v-if="!editing" v-model="importMode" :options="importModes" label="导入方式" />
      <el-form label-position="top" @submit.prevent="save()">
        <el-form-item label="服务名称" required>
          <el-input v-model="serviceName" aria-label="服务名称" maxlength="80" placeholder="company-api" />
        </el-form-item>
        <el-form-item label="服务描述">
          <el-input v-model="serviceDescription" aria-label="服务描述" type="textarea" :rows="2" resize="none"
            placeholder="简要说明服务的用途和能力（选填）" />
        </el-form-item>
        <div v-if="importMode === 'paste'" class="mcp-paste-panel">
          <strong>服务配置 JSON</strong><span class="muted">（仅限单个服务）</span>
          <el-input v-model="pasted" class="mcp-json-input" type="textarea" :rows="editing ? 12 : 7" spellcheck="false"
            aria-label="单台 MCP 服务 JSON 配置"
            placeholder='{"mcpServers":{"company-api":{"url":"https://example.com/mcp"}}}' />
        </div>
        <template v-else>
          <el-form-item label="连接方式" required>
            <ElRadioGroup v-model="manual.transport" aria-label="连接方式">
              <ElRadio v-for="(label, transport) in mcpTransportLabels" :key="transport" :value="transport">{{ label }}</ElRadio>
            </ElRadioGroup>
          </el-form-item>
          <template v-if="local">
            <el-form-item label="启动命令" required><el-input v-model="manual.command" aria-label="启动命令" placeholder="npx" /></el-form-item>
            <section class="mcp-row-list" aria-label="参数">
              <span>参数</span>
              <div v-if="manual.args.length" ref="argList" class="mcp-rows">
                <div v-for="(arg, index) in manual.args" :key="arg.rowId" class="mcp-arg-row">
                  <el-input v-model="arg.value" :aria-label="`第 ${index + 1} 个参数`" />
                  <el-button text :icon="X" :aria-label="`删除参数 ${index + 1}`" title="删除参数" @click="manual.args.splice(index, 1)" />
                </div>
              </div>
              <el-button class="mcp-add-row" :icon="Plus" @click="addArgument">添加参数</el-button>
            </section>
          </template>
          <template v-else>
            <el-form-item label="服务地址" required>
              <el-input v-model="manual.endpoint" aria-label="服务地址" :placeholder="manual.transport === 'sse' ? 'https://example.com/sse' : 'https://example.com/mcp'" />
            </el-form-item>
            <el-form-item label="认证方式">
              <el-select v-model="manual.auth" aria-label="认证方式" placeholder="沿用原认证配置">
                <el-option label="无需认证" value="none" />
                <el-option label="Bearer Token" value="organization" />
                <el-option label="OAuth" value="oauth" />
              </el-select>
            </el-form-item>
            <div v-if="manual.auth === 'oauth'" class="mcp-oauth-fields">
              <el-form-item label="Client ID（可选）">
                <el-input v-model="manual.clientId" aria-label="Client ID" placeholder="留空使用动态注册" />
              </el-form-item>
              <el-form-item label="Scope（可选）">
                <el-input v-model="manual.scope" aria-label="Scope" placeholder="多个权限用空格分隔" />
              </el-form-item>
            </div>
            <el-form-item v-if="manual.auth === 'organization'" label="Bearer Token">
              <el-input v-model="manual.token" aria-label="Bearer Token"
                type="password" autocomplete="off" show-password :placeholder="keepToken ? mcpSecretMask : '输入凭据'" />
              <p v-if="endpointChanged" class="muted mcp-import-help">
                更换服务地址后，原凭据将失效，请重新配置。
              </p>
            </el-form-item>
          </template>
          <section class="mcp-row-list" :aria-label="rowLabel">
            <span>{{ rowLabel }}</span>
            <div v-if="valueRows.length" ref="valueList" class="mcp-rows">
              <div v-for="(row, index) in valueRows" :key="row.rowId" class="mcp-value-row">
                <el-input :model-value="row.key" placeholder="名称" :aria-label="`${rowLabel}名称 ${index + 1}`" autocomplete="off"
                  @update:model-value="changeKey(row, $event)" />
                <el-input v-model="row.value" :aria-label="`${rowLabel}值 ${index + 1}`" autocomplete="off"
                  :type="row.secret ? 'password' : 'text'"
                  :placeholder="row.ref ? targetChanged ? '请重新填写密钥' : mcpSecretMask : '值'" />
                <el-checkbox :model-value="row.secret" :disabled="sensitiveMcpKey(row.key)"
                  :aria-label="`${rowLabel} ${index + 1} 作为密钥`" @change="changeSecret(row, $event === true)">作为密钥</el-checkbox>
                <el-button text :icon="X" :aria-label="`删除${rowLabel} ${index + 1}`" :title="`删除${rowLabel}`"
                  @click="valueRows.splice(index, 1)" />
              </div>
            </div>
            <el-button class="mcp-add-row" :icon="Plus" @click="addValueRow">添加{{ rowLabel }}</el-button>
          </section>
        </template>
      </el-form>
      <div ref="testAction" class="mcp-test-action">
        <el-button title="检查当前配置，不保存。" @click="test">{{ canRetry ? '重新测试' : '测试连接' }}</el-button>
        <span v-if="result && !error" role="status" :title="checkedTime">
          <el-tag size="small" :type="result.tools === 'stale' || result.issue === 'authorization' ? 'warning' : savingEnabledBlocked ? 'danger' : 'success'">{{ checkLabel }}</el-tag>
        </span>
        <el-button v-if="needsAuthorization" type="primary" link @click="authorize">去授权</el-button>
      </div>
      <p v-if="!error && result?.status === '异常'" role="alert" class="mcp-import-error">
        {{ result.message }}<span v-if="keptPrevious">新配置未生效，仍使用原配置。</span>
      </p>
      <p v-else-if="!error && result?.tools && result.tools !== 'empty'" class="mcp-notice">{{ result.message }}</p>
      <p v-else-if="!result && !error && canRetry && toolNotice" class="mcp-notice">{{ toolNotice }}</p>
      <div v-if="testedTools" class="mcp-tested-tools">
        <strong>{{ result?.tools === 'partial' ? '工具预览' : '工具列表' }}（{{ testedTools.length }}）</strong>
        <McpToolList :tools="testedTools" />
      </div>
      <section v-if="preview" class="mcp-preview" aria-label="配置预览">
        <strong>配置预览</strong>
        <p>服务名称 {{ preview.name }}<span v-if="preview.duplicate" class="muted">（重名时自动编号）</span></p>
        <p v-if="serviceDescription.trim()">服务描述 {{ serviceDescription.trim() }}</p>
        <p>{{ preview.transport }} · {{ preview.target }}</p>
        <p v-if="preview.auth">认证方式 {{ preview.auth }}</p>
        <p v-if="preview.headers">请求头 {{ preview.headers }}</p>
        <p v-if="preview.variables" class="muted">配置含变量占位符，请核对{{ organization ? '组织' : '个人' }}运行环境中的变量。</p>
      </section>
    </div>
    <template #footer>
      <el-button v-if="viewing" @click="emit('close')">关闭</el-button>
      <div v-else class="mcp-import-footer">
        <p v-if="error" role="alert" class="mcp-import-error">{{ error }}</p>
        <div class="mcp-save-actions">
          <el-button @click="emit('close')">取消</el-button>
          <el-button :type="offerActivation ? 'default' : 'primary'"
            :title="offerActivation || connection?.status === '已停用' ? '保存后保持停用。' : '保存时自动检测接入信息。'" @click="save()">保存</el-button>
          <el-button v-if="offerActivation" type="primary" :disabled="savingEnabledBlocked" @click="save(true)">保存并启用</el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<style>
.mcp-dialog.el-dialog {
  --el-dialog-padding-primary: clamp(16px, 3vw, 22px);
  padding: 0;
  border: 1px solid var(--line);
}
.mcp-dialog .el-dialog__header {
  padding: 16px 44px 14px var(--el-dialog-padding-primary);
  border-bottom: 1px solid var(--line);
  overflow-wrap: anywhere;
}
.mcp-dialog .el-dialog__title { font-size: 18px; font-weight: 650; color: var(--text); }
.mcp-dialog .el-dialog__body { padding: 16px var(--el-dialog-padding-primary); }
.mcp-dialog .el-dialog__footer {
  padding: 12px var(--el-dialog-padding-primary);
  border-top: 1px solid var(--line);
  background: var(--surface);
  border-radius: 0 0 14px 14px;
}
.mcp-dialog :is(.el-input__inner, .el-textarea__inner):focus-visible { outline: none; }
</style>

<style scoped>
.mcp-import-body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.mcp-import-body .page-segments { width: 100%; }
.mcp-import-body :deep(.page-segment) { flex: 1; }
.mcp-import-body :deep(.el-form-item:last-child) { margin-block-end: 0; }
.mcp-import-body :deep(.el-radio-group) { column-gap: 18px; }
.mcp-import-body :deep(.el-radio) { margin-inline-end: 0; }
.mcp-oauth-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; }
.mcp-oauth-fields :deep(.el-form-item) { margin-bottom: 0; }
.mcp-row-list, .mcp-rows { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
.mcp-row-list { color: var(--el-text-color-regular); line-height: 20px; }
.mcp-row-list:not(:last-child) { margin-bottom: 16px; }
.mcp-row-list .mcp-add-row {
  width: 100%; height: 32px; padding: 0; border: 1px dashed var(--el-border-color);
  border-radius: 8px; font-size: 13px; font-weight: 400;
}
.mcp-row-list .mcp-add-row:hover { border-color: var(--line-strong); }
.mcp-arg-row { display: grid; align-items: center; grid-template-columns: minmax(0, 1fr) 28px; gap: 8px; }
.mcp-value-row {
  display: grid; grid-template-columns: minmax(0, 4fr) minmax(0, 5fr) auto 28px;
  align-items: center; gap: 8px;
}
.mcp-value-row :deep(.el-checkbox) { margin: 0; }
.mcp-rows :deep(.el-button) { width: 28px; padding: 0; color: var(--muted); }
.mcp-rows :deep(.el-button:hover) { color: var(--el-color-danger); }
@media (max-width: 560px) {
  .mcp-oauth-fields { grid-template-columns: minmax(0, 1fr); }
  .mcp-value-row { grid-template-columns: minmax(0, 1fr) 28px; gap: 6px; }
  .mcp-value-row :deep(.el-input) { grid-column: 1 / -1; }
  .mcp-value-row + .mcp-value-row { border-top: 1px solid var(--el-border-color-light); padding-top: 10px; }
}
.mcp-import-help { margin: 4px 0 0; line-height: 1.5; }
.mcp-paste-panel .mcp-json-input { margin-block-start: 10px; }
.mcp-json-input :deep(textarea) { font-family: ui-monospace, SFMono-Regular, monospace; overflow-wrap: anywhere; }
.mcp-preview { padding: 12px; border: 1px solid var(--el-border-color-light); border-radius: 8px; overflow-wrap: anywhere; }
.mcp-preview p { margin-block: 5px 0; }
.mcp-test-action { scroll-margin-block-start: 16px; flex-wrap: wrap; }
.mcp-test-action :deep(.el-button + .el-button) { margin-inline-start: 0; }
.mcp-notice { margin: 0; line-height: 1.6; overflow-wrap: anywhere; }
.mcp-tested-tools { border-top: 1px solid var(--line); padding-top: 12px; }
.mcp-tested-tools .mcp-tools { margin-top: 8px; }
.mcp-tested-tools :deep(ul) { max-height: min(36dvh, 280px); }
.mcp-tested-tools :deep(li:not(:last-child)) { padding-bottom: 10px; }
.mcp-tested-tools :deep(li + li) { padding-top: 10px; }
.mcp-import-error {
  flex-basis: 100%; max-height: 16dvh; overflow: auto; overflow-wrap: anywhere; margin: 0;
  text-align: start; font-size: 13px; line-height: 1.5; color: var(--el-color-danger);
}
.mcp-import-footer, .mcp-test-action, .mcp-save-actions { display: flex; align-items: center; gap: 8px; }
.mcp-import-footer { flex-wrap: wrap; }
.mcp-save-actions { margin-inline-start: auto; }
.mcp-save-actions :deep(.el-button + .el-button) { margin-inline-start: 0; }
@media (max-width: 400px) {
  .mcp-import-footer :deep(.el-button) { padding-inline: 8px; }
}
</style>
