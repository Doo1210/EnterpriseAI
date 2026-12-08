<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { ElDrawer, ElMessage } from 'element-plus'
import { Archive, History, Plug, Upload } from 'lucide-vue-next'
import PageHeader from '@/components/PageHeader.vue'
import { businessAssetExamples, businessAssetPackageSizeLimit, demoBusinessApiEndpoint, readBusinessAssetPackage,
  type BusinessAssetImport, type BusinessAssetPackage } from '@/businessAssetPackage'
import { useBusinessAssetImportsStore, type ConnectorSetup } from '@/stores/businessAssetImports'
import { usePlatformStore } from '@/stores/platform'

const platform = usePlatformStore()
const imports = useBusinessAssetImportsStore()
const fileInput = ref<HTMLInputElement>()
const importing = ref(false)
const showingHistory = ref(false)
const fileName = ref('')
const pack = shallowRef<BusinessAssetPackage>()
const choices = ref<Record<string, ConnectorSetup>>({})
const checkedDrafts = ref<Record<string, string>>({})
const errors = ref<Record<string, string>>({})
const editor = ref('')
const error = ref('')
const receipt = shallowRef<BusinessAssetImport>()
let readNumber = 0

const connectors = computed(() => platform.organizationConnections.filter(item => item.type === '业务 API'))
const members = computed(() => platform.users.filter(item => item.status !== 'disabled'))
const importIssue = computed(() => pack.value ? imports.packageIssue(pack.value) : '')
const prior = computed(() => pack.value && !importIssue.value ? imports.priorImport(pack.value) : undefined)
const verified = (key: string) => checkedDrafts.value[key] === JSON.stringify(choices.value[key])
const connectorPlans = computed(() => {
  const packageToImport = pack.value
  if (!packageToImport) return []
  return packageToImport.connectors.map(template => {
    const setup = choices.value[template.id]
    const issue = imports.connectorIssue(packageToImport, template.id, setup)
    const targetName = setup?.mode === 'reuse' ? connectors.value.find(item => item.id === setup.id)?.name : setup?.name.trim()
    const ready = !!setup && !issue && (setup.mode === 'reuse' || verified(template.id))
    return { template, setup, issue, targetName, ready }
  })
})
const connectorPlanById = computed(() => new Map(connectorPlans.value.map(plan => [plan.template.id, plan])))
const remainingConnections = computed(() => connectorPlans.value.filter(plan => !plan.ready).length)
const canImport = computed(() => !!pack.value && !importIssue.value && (!!prior.value || !!editor.value && !remainingConnections.value))
const dateTime = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short' })

function resetImport() {
  readNumber++
  pack.value = undefined
  fileName.value = ''
  choices.value = {}
  checkedDrafts.value = {}
  errors.value = {}
  editor.value = platform.currentUser.id
  error.value = ''
}

function startImport(example?: typeof businessAssetExamples[number]) {
  if (example) useExample(example)
  else resetImport()
  importing.value = true
}

function selectPack(contents: string, name: string, mode = 'reuse') {
  const parsed = readBusinessAssetPackage(contents)
  fileName.value = name
  choices.value = Object.fromEntries(parsed.connectors.map(item => [item.id, mode === 'create'
    ? newConnection(item.name) : { mode: 'reuse', id: connectors.value.find(connection =>
      !imports.connectorIssue(parsed, item.id, { mode: 'reuse', id: connection.id }))?.id ?? '' }]))
  pack.value = parsed
}

async function readFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  resetImport()
  const reading = readNumber
  if (file.size > businessAssetPackageSizeLimit) {
    error.value = '资产包大小不能超过 256 KB。'
    return
  }
  try {
    const contents = await file.text()
    if (reading === readNumber) selectPack(contents, file.name)
  } catch (reason) {
    if (reading === readNumber) error.value = reason instanceof Error ? reason.message : '读取文件失败。'
  }
}

function useExample(example: typeof businessAssetExamples[number]) {
  resetImport()
  selectPack(example.manifest, example.label + '.json', example.mode)
  if (example.mode === 'create') {
    for (const setup of Object.values(choices.value)) {
      if (setup.mode === 'create') setup.endpoint = demoBusinessApiEndpoint
    }
  }
}

function newConnection(name: string): ConnectorSetup {
  return { mode: 'create', name, endpoint: '', credentialMode: 'none', credentialValue: '' }
}

function setMode(key: string, name: string, mode: 'reuse' | 'create') {
  choices.value[key] = mode === 'create' ? newConnection(name) : { mode: 'reuse', id: '' }
  delete errors.value[key]
  delete checkedDrafts.value[key]
}

function checkConnector(key: string) {
  if (!pack.value) return
  const issue = imports.connectorIssue(pack.value, key, choices.value[key])
  errors.value[key] = issue
  if (issue) delete checkedDrafts.value[key]
  else checkedDrafts.value[key] = JSON.stringify(choices.value[key])
}

function createSetup(key: string) {
  const setup = choices.value[key]
  return setup?.mode === 'create' ? setup : undefined
}

function changeCredential(key: string, mode: 'none' | 'environment' | 'organization') {
  const setup = createSetup(key)
  if (setup) {
    setup.credentialMode = mode
    setup.credentialValue = ''
    delete errors.value[key]
  }
}

function setCredentialValue(key: string, value: string) {
  const setup = createSetup(key)
  if (setup) {
    setup.credentialValue = value
    delete errors.value[key]
  }
}

function setConnectionField(key: string, field: 'name' | 'endpoint', value: string) {
  const setup = createSetup(key)
  if (setup) {
    setup[field] = value
    delete errors.value[key]
  }
}

function confirmImport() {
  if (!pack.value || !canImport.value) return
  try {
    const duplicate = !!prior.value
    receipt.value = imports.importPackage(pack.value, choices.value, editor.value)
    importing.value = false
    resetImport()
    ElMessage.success(duplicate ? '已打开原导入结果' : '资产包已导入')
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : '导入失败，请重试。'
  }
}

function receiptNames(result: BusinessAssetImport, resourceIds: string[]) {
  return resourceIds.map(id => result.tools.find(tool => tool.id === id)?.name ?? id).join('、')
}
</script>

<template>
  <section class="page-surface page-with-control-inset list-page" aria-label="资产包管理">
    <PageHeader title="资产包管理">
      <template #actions>
        <el-button :icon="History" @click="showingHistory = true">导入记录</el-button>
        <el-button type="primary" :icon="Upload" @click="startImport()">导入资产包</el-button>
      </template>
    </PageHeader>

    <div class="page-body list-scroll">
      <section class="asset-package-examples" aria-labelledby="asset-package-examples-title">
        <h2 id="asset-package-examples-title">业务 API 导入示例</h2>
        <div class="asset-package-example-grid">
          <article v-for="example in businessAssetExamples" :key="example.mode" class="panel asset-package-example">
            <span class="asset-package-icon"><Plug :size="18" aria-hidden="true" /></span>
            <div>
              <h3>{{ example.name }}</h3>
              <p>{{ example.description }}</p>
            </div>
            <el-button @click="startImport(example)">{{ example.label }}</el-button>
          </article>
        </div>
      </section>
    </div>

    <ElDrawer v-model="showingHistory" title="导入记录" size="min(100vw, 500px)" append-to-body>
      <el-empty v-if="!platform.businessAssetImports.length" description="暂无资产包导入记录" :image-size="72" />
      <div v-else class="asset-package-list">
        <article v-for="item in platform.businessAssetImports" :key="item.id" class="panel asset-package-record">
          <span class="asset-package-icon"><Archive :size="19" aria-hidden="true" /></span>
          <div class="asset-package-record-body">
            <h2>{{ item.name }}</h2>
            <p>v{{ item.version }} · {{ item.connectors.length }} 个连接器 · {{ item.tools.length }} 个工具 · {{ item.agents.length }} 个 Agent</p>
            <p>{{ item.actor }} · <time :datetime="item.at">{{ dateTime.format(new Date(item.at)) }}</time></p>
          </div>
          <el-tag type="success" effect="plain">导入成功</el-tag>
          <el-button @click="receipt = item">查看结果</el-button>
        </article>
      </div>
    </ElDrawer>

    <el-dialog v-model="importing" title="导入资产包" width="min(680px, calc(100vw - 28px))"
      class="organization-dialog" align-center append-to-body @close="resetImport">
      <div class="asset-package-form">
        <div class="asset-package-actions">
          <input ref="fileInput" type="file" accept=".json,application/json" aria-label="资产包 JSON 文件" hidden @change="readFile">
          <el-button :icon="Upload" @click="fileInput?.click()">选择 JSON 文件</el-button>
          <el-button v-for="example in businessAssetExamples" :key="example.mode" @click="useExample(example)">{{ example.label }}</el-button>
        </div>
        <p v-if="!pack" class="muted">上传包含连接器模板、业务工具配置和企业助理的 JSON 资产包。连接地址和凭据在目标组织配置。</p>
        <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />

        <template v-if="pack">
          <section class="asset-package-stage" aria-labelledby="asset-package-contents">
            <h2 id="asset-package-contents">包内清单</h2>
            <div class="asset-package-manifest">
              <div>
                <strong>{{ pack.name }}</strong><span class="muted"> · v{{ pack.version }}</span>
                <p class="muted">{{ pack.connectors.length }} 个连接器模板 · {{ pack.tools.length }} 个业务工具 · {{ pack.agents.length }} 个企业助理</p>
              </div>
              <small class="muted">{{ fileName }}</small>
            </div>
          </section>
          <el-alert v-if="importIssue" :title="importIssue" type="error" :closable="false" show-icon />
          <el-alert v-else-if="prior" title="此资产包已导入，可查看已有结果。" type="info" :closable="false" show-icon />
          <el-form v-else label-position="top" class="asset-package-form" @submit.prevent>
            <h2 class="asset-package-stage-title">配置现场连接</h2>
            <section v-for="{ template, setup, ready, issue, targetName } in connectorPlans" :key="template.id" class="asset-package-step panel">
              <h3>{{ template.name }} <el-tag size="small" effect="plain">包内模板</el-tag></h3>
              <el-radio-group :model-value="setup?.mode" :aria-label="`${template.name}的连接方式`"
                @update:model-value="setMode(template.id, template.name, $event as 'reuse' | 'create')">
                <el-radio-button value="reuse">复用已有连接器</el-radio-button>
                <el-radio-button value="create">按模板新建</el-radio-button>
              </el-radio-group>

              <template v-if="setup?.mode === 'reuse'">
                <el-form-item label="目标业务 API 连接器" required>
                  <el-select v-model="setup.id" filterable aria-label="业务 API 连接器" placeholder="选择已有连接器">
                    <el-option v-for="connection in connectors" :key="connection.id" :value="connection.id"
                      :label="`${connection.name} · ${connection.status}`" />
                  </el-select>
                </el-form-item>
                <p v-if="setup.id && issue" role="alert" class="asset-package-error">
                  {{ issue }}
                </p>
                <p v-else-if="ready" class="asset-package-ready" role="status">将复用 {{ targetName }}，保留原配置和授权。</p>
              </template>
              <template v-else-if="setup?.mode === 'create'">
                <div class="asset-package-fields">
                  <el-form-item label="连接器名称" required>
                    <el-input :model-value="createSetup(template.id)?.name" aria-label="连接器名称"
                      @update:model-value="setConnectionField(template.id, 'name', $event)" />
                  </el-form-item>
                  <el-form-item label="API 基础地址" required>
                    <el-input :model-value="createSetup(template.id)?.endpoint" aria-label="API 基础地址" placeholder="https://api.example.com"
                      @update:model-value="setConnectionField(template.id, 'endpoint', $event)" />
                  </el-form-item>
                  <el-form-item label="凭据方式">
                    <el-select :model-value="createSetup(template.id)?.credentialMode" aria-label="凭据方式"
                      @update:model-value="changeCredential(template.id, $event)">
                      <el-option label="无需凭据" value="none" />
                      <el-option label="环境配置" value="environment" />
                      <el-option label="组织凭据" value="organization" />
                    </el-select>
                  </el-form-item>
                  <el-form-item v-if="createSetup(template.id)?.credentialMode === 'organization'" label="演示用组织凭据" required>
                    <el-input :model-value="createSetup(template.id)?.credentialValue" aria-label="演示用组织凭据" type="password" autocomplete="off"
                      @update:model-value="setCredentialValue(template.id, $event)" />
                  </el-form-item>
                </div>
                <div class="asset-package-actions">
                  <el-button @click="checkConnector(template.id)">模拟检测</el-button>
                  <span v-if="ready" class="asset-package-ready" role="status">模拟预检通过，导入后连接器初始为停用。</span>
                  <span v-else-if="errors[template.id] || issue" class="asset-package-error" role="status">{{ errors[template.id] || issue }}</span>
                  <span v-else class="muted">待模拟检测</span>
                </div>
              </template>
            </section>
            <section class="asset-package-stage" aria-labelledby="asset-package-import-plan">
              <h2 id="asset-package-import-plan">确认导入计划</h2>
              <div class="asset-package-plan">
                <div>
                  <h3>新建业务工具</h3>
                  <p v-for="item in pack.tools" :key="item.id">{{ item.name }}
                    <small>{{ item.operation.method }} {{ item.operation.path }} · {{ connectorPlanById.get(item.connector)?.targetName || '待选择目标连接' }}</small>
                  </p>
                </div>
                <div>
                  <h3>新建企业助理</h3>
                  <p v-for="item in pack.agents" :key="item.id">{{ item.name }}
                    <small>自动绑定 {{ item.tools.map(id => pack?.tools.find(tool => tool.id === id)?.name).join('、') }}</small>
                  </p>
                </div>
              </div>
              <el-form-item label="助理初始编辑者" required>
                <el-select v-model="editor" filterable aria-label="助理初始编辑者">
                  <el-option v-for="member in members" :key="member.id" :label="member.name" :value="member.id" />
                </el-select>
              </el-form-item>
              <p v-if="remainingConnections" class="muted" role="status">还有 {{ remainingConnections }} 个必需连接待选择或检测。</p>
              <p class="muted">平台先处理连接器，再登记工具和助理。新建对象初始为停用，启用并分配使用权后成员才可使用。</p>
            </section>
          </el-form>
        </template>
      </div>
      <template #footer>
        <el-button @click="importing = false">取消</el-button>
        <el-button type="primary" :disabled="!canImport" @click="confirmImport">{{ prior ? '查看已有结果' : '确认导入' }}</el-button>
      </template>
    </el-dialog>

    <el-dialog :model-value="!!receipt" title="资产包导入结果" width="min(620px, calc(100vw - 28px))"
      class="organization-dialog" align-center append-to-body @update:model-value="receipt = undefined">
      <div v-if="receipt" class="asset-package-form">
        <div class="asset-package-manifest">
          <strong>{{ receipt.name }} · v{{ receipt.version }}</strong>
          <el-tag type="success" effect="plain">导入成功</el-tag>
        </div>
        <dl class="asset-package-result">
          <dt>连接器</dt>
          <dd v-for="item in receipt.connectors" :key="item.key">
            <RouterLink :to="{ name: 'admin-connectors', params: { id: item.id } }">{{ item.name }}</RouterLink>
            <span class="muted">{{ item.reused ? '复用已有连接' : '按模板新建' }}</span>
          </dd>
          <dt>业务工具</dt>
          <dd v-for="item in receipt.tools" :key="item.key">
            <RouterLink :to="{ name: 'admin-tools', params: { id: item.id } }">{{ item.name }}</RouterLink>
            <span class="muted">连接 {{ receipt.connectors.find(connection => connection.id === item.connectionId)?.name }}</span>
          </dd>
          <dt>企业助理</dt>
          <dd v-for="item in receipt.agents" :key="item.key">
            <RouterLink :to="{ name: 'admin-assistants', params: { id: item.id } }">{{ item.name }}</RouterLink>
            <span class="muted">已绑定 {{ receiptNames(receipt, item.resourceIds) }}</span>
          </dd>
        </dl>
        <p class="muted">成员使用前，在「能力与资源」启用并检测新连接器，再启用工具和助理，分别分配使用权。</p>
      </div>
      <template #footer><el-button @click="receipt = undefined">关闭</el-button></template>
    </el-dialog>
  </section>
</template>

<style scoped>
.asset-package-examples, .asset-package-list, .asset-package-form { display: grid; gap: 12px; }
.asset-package-examples { max-width: 850px; justify-items: start; }
.asset-package-examples h2 { margin: 0; font-size: 15px; }
.asset-package-example-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 12px; width: 100%; }
.asset-package-example {
  display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: 1fr auto;
  align-items: start; gap: 12px; padding: 14px;
}
.asset-package-example .el-button { grid-column: 2; justify-self: start; }
.asset-package-example h3, .asset-package-record h2 { margin: 0 0 3px; font-size: 15px; }
.asset-package-example p, .asset-package-record p { margin: 0; font-size: 12px; color: var(--text-secondary); }
.asset-package-record { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 14px; }
.asset-package-icon { display: grid; place-items: center; width: 38px; height: 38px; background: var(--soft); color: var(--accent); border-radius: var(--radius-surface); }
.asset-package-record-body { flex: 1 1 180px; min-width: 0; overflow-wrap: anywhere; }
.asset-package-actions, .asset-package-manifest { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.asset-package-actions :deep(.el-button + .el-button) { margin-left: 0; }
.asset-package-manifest { justify-content: space-between; }
.asset-package-form p { margin: 0; }
.asset-package-stage, .asset-package-step { display: grid; gap: 8px; }
.asset-package-stage { border-top: 1px solid var(--line); padding-top: 12px; }
.asset-package-stage > h2, .asset-package-stage-title { margin: 0; font-size: 15px; }
.asset-package-step { padding: 12px; }
.asset-package-step h3, .asset-package-plan h3 { margin: 0; font-size: 14px; }
.asset-package-step :deep(.el-form-item), .asset-package-stage :deep(.el-form-item) { margin-bottom: 0; }
.asset-package-fields, .asset-package-plan { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 215px), 1fr)); gap: 12px; }
.asset-package-plan p { margin-top: 4px; overflow-wrap: anywhere; }
.asset-package-plan small { display: block; color: var(--text-secondary); }
.asset-package-ready { color: var(--el-color-success-dark-2); }
.asset-package-error { color: var(--el-color-danger); }
.asset-package-result { display: grid; gap: 5px; margin: 0; }
.asset-package-result dt { font-weight: 650; margin-top: 6px; }
.asset-package-result dd { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; margin: 0; }
.asset-package-result a { color: var(--accent); }
</style>
