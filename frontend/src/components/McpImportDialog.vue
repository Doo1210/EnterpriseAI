<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage, ElRadio, ElRadioGroup } from 'element-plus'
import FilterTabs from '@/components/FilterTabs.vue'
import { mcpImportIssue, mcpStdioFromFields, mcpTransportLabels, parseMcpImport, simulateMcpImportTest, uniqueMcpName,
  type McpImportDraft, type McpTransport } from '@/mcpConnection'
import { useOrganizationAdminStore } from '@/stores/organizationAdmin'
import { usePlatformStore } from '@/stores/platform'

const open = defineModel<boolean>({ required: true })
const props = defineProps<{ scope: 'personal' | 'organization' }>()
const emit = defineEmits<{ saved: [name: string] }>()
const admin = useOrganizationAdminStore()
const platform = usePlatformStore()
const mode = ref('manual')
const modes = [{ value: 'manual', label: '手动添加' }, { value: 'paste', label: '粘贴配置' }]
const fresh = () => ({ name: '', transport: 'http' as McpTransport, endpoint: '', command: '', args: '', env: '', bearer: '', auth: 'none' })
const manual = ref(fresh())
const pasted = ref('')
const error = ref('')
const result = ref<ReturnType<typeof simulateMcpImportTest>>()
const preview = ref<{ name: string; duplicate: boolean; transport: string; target: string; variables: boolean }>()
const savingEnabledBlocked = computed(() => result.value?.status === '异常')
const dateTime = new Intl.DateTimeFormat('zh-CN', { timeStyle: 'medium' })
const checkedTime = computed(() => result.value ? dateTime.format(new Date(result.value.at)) : '')

watch(open, value => {
  manual.value = fresh()
  pasted.value = ''
  if (value) mode.value = 'manual'
})
watch([mode, manual, pasted], () => {
  error.value = ''
  result.value = undefined
  preview.value = undefined
}, { deep: true, flush: 'sync' })
watch(() => platform.currentUser.id, () => { open.value = false })

function manualDraft(): McpImportDraft {
  const { name, transport, endpoint, command, args, env, bearer, auth } = manual.value
  if (transport !== 'stdio') return { name, endpoint: endpoint.trim(), mcpConfig: { transport },
    credentialMode: auth === 'bearer' ? 'organization' : 'none', credentialValue: auth === 'bearer' ? bearer.trim() : undefined }
  return { name, endpoint: '', mcpConfig: mcpStdioFromFields(command, args, env), credentialMode: 'none' }
}

function currentDraft() {
  try {
    const draft = mode.value === 'paste' ? parseMcpImport(pasted.value) : manualDraft()
    const issue = mcpImportIssue(draft)
    if (issue) throw new Error(issue)
    return draft
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '无法读取 MCP 服务配置。'
  }
}

function test() {
  const draft = currentDraft()
  if (!draft) return
  error.value = ''
  result.value = simulateMcpImportTest(draft)
  if (mode.value !== 'paste') return
  const existing = props.scope === 'personal' ? platform.myMcpConnections : admin.connections
  const name = uniqueMcpName(draft.name, existing.map(item => item.name))
  const config = draft.mcpConfig
  preview.value = { name, duplicate: name !== draft.name.trim(), transport: mcpTransportLabels[config.transport],
    target: config.transport === 'stdio' ? config.command : draft.endpoint, variables: pasted.value.includes('${') }
}

function save(enabled: boolean) {
  if (!open.value || (enabled && savingEnabledBlocked.value)) return
  const draft = currentDraft()
  if (!draft) return
  const connection = props.scope === 'personal' ? platform.importPersonalMcp(draft, enabled, !!result.value)
    : admin.importMcpConnection(draft, enabled, !!result.value)
  if (!connection) {
    error.value = '未能保存，请核对服务配置和当前账号的权限。'
    return
  }
  open.value = false
  ElMessage.success(`已导入 MCP 服务「${connection.name}」`)
  emit('saved', connection.name)
}
</script>

<template>
  <el-dialog v-model="open" title="导入 MCP 服务" width="min(640px, calc(100vw - 24px))" align-center append-to-body
    class="organization-dialog" destroy-on-close :close-on-click-modal="false">
    <div class="mcp-import-body">
      <FilterTabs v-model="mode" :options="modes" label="导入方式" />
      <el-form v-if="mode === 'manual'" id="manual-mcp-import" label-position="top" @submit.prevent="save(false)">
        <el-form-item label="服务名称" required>
          <el-input v-model="manual.name" aria-label="服务名称" maxlength="80" placeholder="company-api" />
        </el-form-item>
        <el-form-item label="连接方式" required>
          <ElRadioGroup v-model="manual.transport" aria-label="连接方式">
            <ElRadio v-for="(label, transport) in mcpTransportLabels" :key="transport" :value="transport">{{ label }}</ElRadio>
          </ElRadioGroup>
        </el-form-item>
        <template v-if="manual.transport === 'stdio'">
          <el-form-item label="启动程序" required><el-input v-model="manual.command" aria-label="启动程序" /></el-form-item>
          <el-form-item label="参数"><el-input v-model="manual.args" aria-label="参数" type="textarea" :rows="2" placeholder="每行一个参数" /></el-form-item>
          <el-form-item label="环境变量"><el-input v-model="manual.env" aria-label="环境变量" type="textarea" :rows="2" placeholder="每行一个变量名" /></el-form-item>
          <p class="muted mcp-import-help">原型登记启动配置和变量名。实际启动由{{ scope === 'personal' ? '个人' : '组织' }}运行环境处理。</p>
        </template>
        <template v-else>
          <el-form-item label="服务地址" required>
            <el-input v-model="manual.endpoint" aria-label="服务地址" :placeholder="manual.transport === 'sse' ? 'https://example.com/sse' : 'https://example.com/mcp'" />
          </el-form-item>
          <el-form-item label="认证方式">
            <el-select v-model="manual.auth" aria-label="认证方式">
              <el-option label="无需认证" value="none" /><el-option label="Bearer Token" value="bearer" />
            </el-select>
          </el-form-item>
          <el-form-item v-if="manual.auth === 'bearer'" label="Bearer Token">
            <el-input v-model="manual.bearer" aria-label="Bearer Token" type="password" autocomplete="off" show-password />
          </el-form-item>
        </template>
      </el-form>
      <div v-else class="mcp-paste-panel">
        <strong>服务配置 JSON</strong>
        <p class="muted mcp-import-help">一次导入一个服务。粘贴后可直接测试或保存。</p>
        <el-input v-model="pasted" class="mcp-json-input" type="textarea" :rows="7" aria-label="单台 MCP 服务 JSON 配置"
          placeholder='{"mcpServers":{"company-api":{"url":"https://example.com/mcp"}}}' />
      </div>
      <section class="mcp-import-test" aria-label="连接测试">
        <div class="mcp-import-test-header">
          <div><strong>测试连接</strong><p class="muted mcp-import-help">{{ mode === 'paste' ? '自动解析当前 JSON 配置，测试不保存。' : '测试当前表单，不保存配置。' }}</p></div>
          <el-button size="small" @click="test">测试连接</el-button>
        </div>
        <p v-if="error" role="alert" class="mcp-import-error">{{ error }}</p>
        <div v-if="result" class="mcp-import-result" role="status">
          <el-tag size="small" :type="result.status === '正常' ? 'success' : 'danger'">{{ result.status === '正常' ? '检测通过' : '检测失败' }}</el-tag>
          <span class="muted">{{ checkedTime }}</span>
          <p>{{ result.message }}</p>
        </div>
      </section>
      <section v-if="preview" class="mcp-import-test" aria-label="配置预览">
        <strong>配置预览</strong>
        <p>服务名称 {{ preview.name }}<span v-if="preview.duplicate" class="muted">（重名时自动编号）</span></p>
        <p>{{ preview.transport }} · {{ preview.target }}</p>
        <p v-if="preview.variables" class="muted">配置含变量占位符，请核对{{ scope === 'personal' ? '个人' : '组织' }}运行环境中的变量。</p>
      </section>
    </div>
    <template #footer>
      <div class="mcp-import-footer">
        <small class="muted">{{ savingEnabledBlocked ? '检测失败，修复后可启用。' : '仅保存时，服务保持停用。' }}</small>
        <div>
          <el-button @click="open = false">取消</el-button>
          <el-button @click="save(false)">保存</el-button>
          <el-button type="primary" :disabled="savingEnabledBlocked" @click="save(true)">保存并启用</el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.mcp-import-body { display: grid; gap: 16px; }
.mcp-import-body :deep(.el-form-item:last-child) { margin-block-end: 0; }
.mcp-import-body :deep(.el-radio-group) { column-gap: 18px; }
.mcp-import-body :deep(.el-radio) { margin-inline-end: 0; }
.mcp-import-help { margin: 4px 0 0; line-height: 1.5; }
.mcp-paste-panel .mcp-json-input { margin-block-start: 10px; }
.mcp-json-input :deep(textarea) { font-family: ui-monospace, SFMono-Regular, monospace; overflow-wrap: anywhere; }
.mcp-import-test { padding: 12px; border: 1px solid var(--el-border-color-light); border-radius: 8px; overflow-wrap: anywhere; }
.mcp-import-test p { margin-block: 5px 0; }
.mcp-import-test-header, .mcp-import-footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.mcp-import-result { margin-block-start: 8px; }
.mcp-import-result .muted { margin-inline-start: 8px; }
.mcp-import-error { color: var(--el-color-danger); }
.mcp-import-footer > div { margin-inline-start: auto; }
.mcp-import-footer :deep(.el-button + .el-button) { margin-inline-start: 6px; }
</style>
