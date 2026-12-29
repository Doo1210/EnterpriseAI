<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Check, ChevronDown, CircleAlert, CircleCheck, FlaskConical, LoaderCircle, Minus, Upload, X } from 'lucide-vue-next'
import AdminAssetBindings from './AdminAssetBindings.vue'
import AdminAssetResults from './AdminAssetResults.vue'
import { assetScenarios, packageItems, readAssetFile, readBusinessAssetPackage, resourceKey, type BusinessAssetPackage } from '@/businessAssetPackage'
import { executionSteps, useBusinessAssetImportsStore } from '@/stores/businessAssetImports'
import { usePlatformStore } from '@/stores/platform'
import { slotValue } from '@/assetSlots'

const emit = defineEmits<{ detail: [id: string]; started: [] }>()
const platform = usePlatformStore()
const registry = useBusinessAssetImportsStore()
const stages = ['解析与预检', '资源绑定', '执行导入', '导入结果']
const input = ref<HTMLInputElement>()
const open = ref(false)
const reading = ref(false)
const error = ref('')
const active = ref('')
const task = computed(() => registry.mine.find(item => item.id === active.value))
const receipt = computed(() => platform.businessAssetImports.find(item => item.id === active.value))
const report = computed(() => receipt.value && registry.summary(receipt.value))
const step = computed(() => receipt.value ? 3 : task.value?.step ?? 0)
const pack = computed(() => task.value?.pack)
const items = computed(() => pack.value ? packageItems(pack.value) : [])
const conflicts = computed(() => task.value ? registry.conflicts(task.value) : [])
const slots = computed(() => task.value ? registry.groupedSlots(task.value) : [])
const outstanding = computed(() => slots.value.filter(slot => !slotValue(task.value!.values, slot.id)))
const pluginIssues = computed(() => pack.value ? registry.pluginIssues(pack.value) : [])
const internal = computed(() => pack.value?.agents.filter(agent => !task.value?.reuse[resourceKey('agents', agent.id)]).flatMap(agent => {
  const ids = [...agent.skills.map(id => resourceKey('skills', id)), ...agent.knowledge.map(id => resourceKey('knowledge', id)),
    ...agent.mcps.map(id => resourceKey('mcps', id))]
  return ids.length ? [{ name: agent.name, names: ids.map(key => items.value.find(item => item.key === key)?.name) }] : []
}) ?? [])
const missingAccess = computed(() => items.value.filter(item => ['mcps', 'models'].includes(item.group) && !task.value?.reuse[item.key]))
const unresolved = computed(() => conflicts.value.some(item => !item.chosen))
const invalid = computed(() => slots.value.some(slot => {
  const value = slotValue(task.value!.values, slot.id)
  return value && slot.type !== '现场参数' && !registry.slotOptions(slot.type).some(item => item.id === value)
}))
function start(id = '') {
  error.value = ''
  active.value = id
  open.value = true
}
defineExpose({ start })
watch(() => platform.currentUser.id, () => { open.value = false })
function select(pack: BusinessAssetPackage, source: string) {
  error.value = ''
  try {
    active.value = registry.prepare(pack, source)
    if (receipt.value) ElMessage.info('已导入相同内容，已打开原结果。')
    else emit('started')
  } catch (reason) { error.value = (reason as Error).message }
}
function tryExample(item: typeof assetScenarios[number]) {
  select(readBusinessAssetPackage(item.manifest), '内置示例 · ' + item.name)
}
async function selectFile(event: Event) {
  const field = event.target as HTMLInputElement
  const file = field.files?.[0]
  field.value = ''
  if (!file) return
  reading.value = true
  try {
    const parsed = await readAssetFile(file)
    if (open.value) select(parsed, file.name)
  } catch (reason) { error.value = (reason as Error).message }
  finally { reading.value = false }
}
function hide() {
  open.value = false
  if (task.value) ElMessage.info('点击资产包的导入状态，可重新打开本次导入。')
}
async function cancel(reselect = false) {
  const current = task.value
  if (current && [...Object.values(current.values), ...Object.values(current.reuse)].some(value => value?.trim())) {
    try {
      await ElMessageBox.confirm('取消将清除本次导入草稿，不会修改组织资源。', '取消导入', {
        confirmButtonText: '确认取消', cancelButtonText: '保留草稿', type: 'warning',
      })
    } catch { return }
  }
  if (current) registry.discard(current.id)
  if (reselect) start()
  else open.value = false
}
function preflight() {
  if (!task.value) return
  task.value.status = '待确认'
  task.value.step = 0
  task.value.error = ''
  const keys = conflicts.value.map(item => item.key)
  task.value.reuse = Object.fromEntries(Object.entries(task.value.reuse).filter(([key]) => keys.includes(key)))
}
async function confirm() {
  const current = task.value
  if (!current || current.status === '导入中') return
  if (step.value === 0 && slots.value.length) { current.step = 1; return }
  if (outstanding.value.length || pluginIssues.value.length) {
    const owners = new Set(outstanding.value.flatMap(slot => slot.owners))
    const summary = [outstanding.value.length ? `${outstanding.value.length} 项未绑定，涉及 ${owners.size} 个资源` : '',
      pluginIssues.value.length ? '功能插件尚未就绪' : ''].filter(Boolean).join('。')
    try {
      await ElMessageBox.confirm(summary + '。可先导入，再到对应资源目录补齐。必需项未齐时，相关资源暂不可用。', '还有待配置项', {
        confirmButtonText: '确认导入', cancelButtonText: '继续配置', type: 'warning', customClass: 'asset-confirmation',
      })
    } catch { return }
  }
  await registry.submit(current.id)
}
</script>

<template>
  <el-dialog v-model="open" title="导入资产" width="min(720px, calc(100vw - 24px))" align-center append-to-body
    class="organization-dialog import-wizard" destroy-on-close :show-close="false" :close-on-click-modal="false">
    <template #header="{ titleId }">
      <div class="heading">
        <strong :id="titleId">导入资产</strong>
        <button v-if="task" class="icon" type="button" title="隐藏窗口" aria-label="隐藏窗口" @click="hide"><Minus :size="18" /></button>
        <button v-else class="icon" type="button" aria-label="关闭" @click="open = false"><X :size="18" /></button>
      </div>
      <ol class="stages">
        <li v-for="(stage, i) in stages" :key="stage" :class="{ done: i < step, current: i === step }" :aria-current="i === step ? 'step' : undefined">
          <b><Check v-if="i < step" :size="15" /><template v-else>{{ i + 1 }}</template></b>{{ stage }}
        </li>
      </ol>
    </template>
    <div :key="step" class="import-body">
      <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />
      <template v-if="!task && !receipt">
        <input ref="input" type="file" accept=".json,.zip" hidden aria-label="选择资产包文件" @change="selectFile">
        <button type="button" class="picker" :disabled="reading" @click="input?.click()">
          <Upload :size="23" /><strong>{{ reading ? '正在预检…' : '选择资产包文件' }}</strong>
          <small>JSON 或只含 manifest.json 的 ZIP，最大 256 KB</small>
        </button>
      </template>
      <template v-else-if="task && pack">
        <div class="file-info"><strong>{{ pack.name }}</strong><span>v{{ pack.version }}</span><small>{{ task.source }}</small></div>
        <template v-if="step === 0">
          <section>
            <h3>包内资源 · {{ items.length }} 项</h3>
            <div v-for="row in items" :key="row.key" class="item"><span>{{ row.type }}</span><strong>{{ row.name }}</strong>
              <small>{{ task.reuse[row.key] ? '复用已有' : '新增' }}</small>
            </div>
          </section>
          <div v-for="row in conflicts" :key="row.key" class="conflict">
            <strong>已有同名{{ row.type }}「{{ row.name }}」</strong>
            <small>复用会保留原配置和权限。若要新建，请修改文件中的名称。</small>
            <el-select v-model="task.reuse[row.key]" clearable :aria-label="'复用' + row.name" placeholder="选择要复用的组织资源">
              <el-option v-for="match in row.matches" :key="match.id" :value="match.id" :label="match.name + ' · ' + match.id" />
            </el-select>
          </div>
          <div class="checks">
            <p><CircleCheck :size="16" />格式和包内引用检查通过</p>
            <p v-if="slots.length"><CircleAlert :size="16" />{{ slots.length }} 项外部资源或现场参数可在下一步绑定</p>
            <p v-if="pack.tools.length"><CircleAlert :size="16" />旧清单中的工具插件及连接插件仅用于匹配现有实例。</p>
            <p v-if="missingAccess.length"><CircleAlert :size="16" />{{ [...new Set(missingAccess.map(item => item.type))].join('、') }}只登记定义，接入地址和凭据在对应目录配置。</p>
            <p v-if="!slots.length && internal.length"><CircleCheck :size="16" />包内引用将自动恢复，无需手动绑定。</p>
          </div>
          <small>新增资源归企业组织，默认不授予成员权限。管理员可在对应目录维护。</small>
        </template>
        <template v-else-if="step === 1">
          <section v-if="internal.length">
            <h3>包内引用 · 自动恢复</h3>
            <div v-for="entry in internal" :key="entry.name" class="refs"><Check :size="15" />{{ entry.name }} → {{ entry.names.join('、') }}</div>
          </section>
          <section>
            <h3>外部资源绑定 <small>已填写 {{ slots.length - outstanding.length }} / {{ slots.length }}</small></h3>
            <AdminAssetBindings v-model="task.values" :slots="slots" />
            <small>只选择已有的组织资源。未完成的绑定可以在导入后前往对应资源目录补齐。</small>
          </section>
        </template>
        <div v-if="step < 2 && pluginIssues.length" class="conflict">
          <p v-for="issue in pluginIssues" :key="issue">{{ issue }}</p>
          <RouterLink :to="{ name: 'admin-plugins' }">前往插件管理</RouterLink>
        </div>
        <section v-if="step === 2" aria-live="polite">
          <h3>{{ task.error ? '导入失败' : '正在导入' }} <small>{{ task.progress }} / {{ executionSteps.length }}</small></h3>
          <el-progress :percentage="Math.round(task.progress / executionSteps.length * 100)" :show-text="false" :status="task.error ? 'exception' : undefined" />
          <div v-for="(stage, i) in executionSteps" :key="stage" class="stage-row">
            <CircleCheck v-if="i < task.progress" :size="17" />
            <CircleAlert v-else-if="i === task.progress && task.error" :size="17" />
            <LoaderCircle v-else-if="i === task.progress" class="is-loading" :size="17" />
            <i v-else />{{ stage }}
          </div>
          <el-alert v-if="task.error" :title="task.error" type="error" :closable="false" show-icon />
          <small v-else>隐藏窗口后，本次导入将继续执行。</small>
        </section>
      </template>
      <template v-else-if="receipt && report">
        <div class="success">
          <CircleCheck :size="32" />
          <div><h3>{{ receipt.name }}导入成功</h3>
            <small>新增 {{ report.assets.filter(row => !row.reused).length }} 项 · 复用 {{ report.assets.filter(row => row.reused).length }} 项
              <template v-if="report.pending"> · {{ report.pending }} 项待配置</template></small>
          </div>
        </div>
        <AdminAssetResults :receipt="receipt" />
        <small>可在对应资源目录继续配置和授权。模型在会话输入区选择。</small>
      </template>
    </div>
    <template #footer>
      <div v-if="!task && !receipt" class="example-footer">
        <div class="example-links" role="group" aria-labelledby="asset-examples-label">
          <span id="asset-examples-label" class="muted"><FlaskConical :size="15" />原型试用示例</span>
          <el-tooltip v-for="item in assetScenarios" :key="item.name" :content="item.description" placement="top" :show-after="250">
            <el-button link type="primary" :disabled="reading" :aria-label="item.name" @click="tryExample(item)">
              {{ item.name.replace(/资产包$/, '') }}
            </el-button>
          </el-tooltip>
        </div>
        <el-dropdown class="example-menu" trigger="click" placement="top-start" :persistent="false" :disabled="reading">
          <el-button link type="primary" :disabled="reading">原型试用示例<ChevronDown :size="14" /></el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item v-for="item in assetScenarios" :key="item.name" @click="tryExample(item)">{{ item.name }}</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <el-button @click="cancel()">取消</el-button>
      </div>
      <div v-else class="organization-dialog-actions">
        <template v-if="receipt">
          <el-button @click="open = false; emit('detail', receipt.id)">查看详情</el-button>
          <el-button type="primary" @click="open = false">完成</el-button>
        </template>
        <template v-else-if="task?.status === '导入中'"><el-button @click="hide">隐藏窗口</el-button></template>
        <template v-else-if="task?.status === '导入失败'">
          <el-button @click="cancel()">取消导入</el-button>
          <el-button type="primary" @click="preflight">重新预检</el-button>
        </template>
        <template v-else-if="task">
          <el-button v-if="step === 0" link class="left" @click="cancel(true)">重新选择</el-button>
          <el-button v-if="step === 1" @click="preflight">上一步</el-button>
          <el-button @click="cancel()">取消导入</el-button>
          <el-button type="primary" :disabled="unresolved || (step === 1 && invalid)" @click="confirm">
            {{ step === 0 && slots.length ? '下一步' : '确认导入' }}
          </el-button>
        </template>
      </div>
    </template>
  </el-dialog>
</template>
<style scoped>
.heading, .success, .item, .stage-row, .refs, .checks p, .file-info { display: flex; align-items: center; gap: 10px; }
.heading { justify-content: space-between; font-size: 17px; }
button:not(.el-button) { border: none; background: transparent; font: inherit; color: inherit; cursor: pointer; }
.icon { display: grid; padding: 5px; color: var(--text-secondary); border-radius: 5px; }
.stages { display: flex; padding: 0; list-style: none; margin: 20px 0 4px; font-size: 13px; color: var(--text-secondary); }
.stages li { display: flex; align-items: center; gap: 7px; }
.stages li:not(:last-child) { flex: 1; }
.stages li:not(:last-child)::after { content: ''; flex: 1; height: 1px; margin-inline: 4px 11px; background: var(--el-border-color); }
.stages b { display: grid; place-items: center; width: 23px; height: 23px; background: var(--el-fill-color); border-radius: 50%; font-size: 12px; }
.current { color: var(--accent); }
.done, .checks svg, .success svg { color: var(--el-color-success-dark-2); }
.refs svg, .stage-row svg { color: var(--muted); }
.import-body a { color: var(--link); }
.stages .current { font-weight: 600; }
.current b { background: var(--accent); color: white; }
.done b { background: var(--el-color-success-light-9); }
.import-body { display: grid; gap: 17px; font-size: 13px; line-height: 1.55; }
.import-body > * { min-width: 0; }
.import-body button.picker { display: grid; place-items: center; padding: 25px 8px; gap: 5px; color: var(--text-secondary); border: 1px dashed var(--line-strong); border-radius: 10px; }
.import-body small { display: block; font-size: 12px; color: var(--text-secondary); }
.import-body h3 { display: flex; gap: 10px; align-items: center; justify-content: space-between; margin: 0 0 8px; font-size: 14px; }
h3 small { font-weight: normal; }
.example-footer { display: flex; align-items: center; justify-content: space-between; gap: 8px; container-type: inline-size; }
.example-links { display: flex; align-items: center; gap: 14px; font-size: 13px; white-space: nowrap; }
.example-links .muted { display: inline-flex; align-items: center; gap: 5px; }
.example-links .el-button, .example-menu .el-button { margin: 0; padding-inline: 0; font-size: 13px; }
.example-footer .example-menu { display: none; }
@container (max-width: 570px) {
  .example-links { display: none; }
  .example-footer .example-menu { display: inline-flex; }
}
.item strong { flex: 1; }
.stage-row svg, .success svg, .refs svg, .checks svg { flex: none; }
.import-body .picker:hover, .icon:hover { background: var(--el-fill-color-light); }
.checks, .success, .file-info, .conflict { padding: 12px 14px; background: var(--el-fill-color-extra-light); border-radius: 9px; }
.file-info { flex-wrap: wrap; gap: 3px 10px; }
.file-info strong { font-size: 15px; }
.file-info small { width: 100%; }
.file-info span { color: var(--text-secondary); }
.item { padding: 8px 0; border-bottom: 1px solid var(--el-border-color-lighter); }
.item span { width: 54px; color: var(--text-secondary); }
.refs, .checks p, .conflict p { margin: 4px 0; }
.conflict { background: var(--el-color-warning-light-9); }
.conflict .el-select { margin-top: 8px; }
.stage-row { margin-block: 15px; }
.stage-row i { display: block; width: 15px; height: 15px; border: 1px solid var(--el-border-color); border-radius: 50%; }
.success h3 { margin: 0; }
.success svg, .checks svg, .refs svg, .stage-row .lucide-circle-check { color: var(--el-color-success-dark-2); }
.checks .lucide-circle-alert, .stage-row .lucide-circle-alert { color: var(--el-color-warning-dark-2); }
.left { margin-right: auto; }
@media (max-width: 595px) {
  .stages { justify-content: space-between; margin-top: 12px; font-size: 12px; }
  .stages li { flex-direction: column; gap: 3px; flex: 1; }
  .stages li:not(:last-child)::after { display: none; }
}
</style>
