<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { Plus, X, Eye, EyeOff, Trash2, CircleCheck, CircleX, CircleDashed, LoaderCircle,
  ChevronDown, Cable, Info, CircleAlert } from 'lucide-vue-next'
import { resourceIcons } from '@/resourceNavigation'
import { modelCategories, modelCategoryOptions, modelIdentifierIssue, modelProtocols, modelProviders,
  type ModelCategory, type ModelProvider } from '@/modelConfiguration'
import { validResourceEndpoint } from '@/resourceGovernance'
import { modes, providers, connection, savedKeyMask, type AccessMode, type ReadonlyModelConfig, type ModelConnection, type ModelEntry } from '@/modelAccess'
import FilterTabs from './FilterTabs.vue'

const props = defineProps<{
  item?: ModelEntry
  preset?: ModelConnection
  samples?: Pick<ModelEntry, 'id' | 'name'>[]
  admin?: boolean
  catalog?: ModelEntry[]
  inspection?: { model: ReadonlyModelConfig; test?: () => string }
  testIssue?: (item: ModelEntry, token: string) => string
  submit?: (items: ModelEntry[], token: string) => string | void
}>()
const emit = defineEmits<{ close: [] }>()
const Cpu = resourceIcons.模型
const dialog = ref<HTMLDialogElement>()
const initial = props.inspection?.model ?? props.item
const contextLabel = computed(() => {
  if (props.inspection) return props.admin ? undefined : '企业组织 授权'
  return props.admin ? '企业组织' : '个人'
})
const canTest = computed(() => !props.inspection || !!props.inspection.test)
const saved = props.item ?? props.preset
const source = props.inspection?.model ?? saved
const category = ref<ModelCategory>(initial?.group ?? 'chat')
const mode = ref<AccessMode>(source?.provider === 'openai-compatible' ? 'custom' : 'preset')
const config = ref({
  ...(source ?? connection(mode.value)), hasKey: saved?.hasKey ?? false,
  token: props.samples ? 'local-access-placeholder' : '',
})
const visibleKey = ref(false)
watch(() => config.value.token, token => { if (!token) visibleKey.value = false })
const failure = ref('')
let nextId = 0
type State = 'idle' | 'running' | 'ok' | 'failed'
function makeRow(id = '', name = '', state: State = 'idle') {
  return { key: ++nextId, id, name, state, issue: '' }
}
type Row = ReturnType<typeof makeRow>
const rows = ref(initial ? [makeRow(initial.id, !props.inspection && initial.id === initial.name ? '' : initial.name, props.item?.checked ? 'ok' : 'idle')]
  : props.samples?.length ? props.samples.map(item => makeRow(item.id, item.name)) : [makeRow()])
const showResults = ref(false)
const saving = ref(false)
const validating = ref(false)
const showSecretError = ref(false)
const count = computed(() => rows.value.length)
const busy = computed(() => rows.value.some(row => row.state === 'running'))
const checked = computed(() => rows.value.filter(row => row.state === 'ok').length)
const failed = computed(() => rows.value.filter(row => row.state === 'failed').length)
const canGrant = computed(() => props.admin && !initial && count.value === 1 && modelCategories[category.value].directGrant)
const resultLabels = { ok: '已通过', idle: '未测试', failed: '未通过', running: '测试中' }
const resultIcons = { ok: CircleCheck, idle: CircleDashed, failed: CircleX, running: LoaderCircle }
const sessions = new Map<AccessMode, ModelConnection & { token: string }>()
function resetResults() {
  rows.value.forEach(row => { row.state = 'idle' })
  showResults.value = showSecretError.value = false
  failure.value = ''
}
watch(category, resetResults)
watch(mode, (way, oldWay) => {
  sessions.set(oldWay, config.value)
  config.value = sessions.get(way) ?? { ...connection(way), token: '' }
  visibleKey.value = validating.value = false
  resetResults()
})
function selectProvider(key: ModelProvider) {
  config.value = { ...connection(mode.value, key), token: '' }
  visibleKey.value = false
  resetResults()
}
function changeUrl() {
  config.value.hasKey = !!saved?.hasKey && config.value.url.trim() === saved.url && config.value.provider === saved.provider
  resetResults()
}
function normalize(url: string) {
  return url.trim().replace(/\/+$/, '')
}
const urlIssue = computed(() => validResourceEndpoint(config.value.url.trim()) ? '' : '请填写完整的 HTTP 或 HTTPS 基础地址')
const missingKey = computed(() => !config.value.hasKey && !config.value.token.trim())
const mistakes = computed(() => {
  const ids = new Map<string, number>()
  const names = new Map<string, number>()
  const savedNames = new Set<string>()
  const savedIds = new Set<string>()
  const address = normalize(config.value.url)
  for (const item of props.catalog ?? []) {
    if (props.item && props.item.uid === item.uid) continue
    savedNames.add(item.name)
    if (item.group === category.value && normalize(item.url) === address) savedIds.add(item.id)
  }
  return rows.value.map((row, index) => {
    const id = row.id.trim()
    const name = row.name.trim() || id
    let idError = modelIdentifierIssue(id)
    if (!idError && savedIds.has(id)) idError = '此地址已接入该分类下的模型'
    if (!idError && ids.has(id)) idError = '与第 ' + ids.get(id) + ' 行的 ID 重复'
    let nameError = ''
    if (!idError && savedNames.has(name)) nameError = '名称已存在，请更换'
    else if (!idError && names.has(name)) nameError = '与第 ' + names.get(name) + ' 行重名'
    else if (row.name.trim().length > 60) nameError = '名称最多 60 个字符'
    if (id && !ids.has(id)) ids.set(id, index + 1)
    if (name && !names.has(name)) names.set(name, index + 1)
    return { idError, nameError }
  })
})
function reveal(element?: Element | null) {
  const block = element?.closest('.modelRow') || element?.closest('.field')
  block?.scrollIntoView({ block: 'nearest' })
}
async function focusProblem(single?: Row) {
  await nextTick()
  const selector = '[aria-invalid="true"]'
  const scope = single ? dialog.value?.querySelectorAll('.modelRow')[rows.value.indexOf(single)] : dialog.value
  const field = dialog.value?.querySelector<HTMLElement>('.fields ' + selector) || scope?.querySelector<HTMLElement>(selector)
  field?.focus({ preventScroll: true })
  reveal(field)
}
function validate(forTest: boolean, single?: Row) {
  failure.value = ''
  validating.value = true
  showSecretError.value = forTest && missingKey.value
  const invalid = mistakes.value.some((x, i) => (!single || rows.value[i] === single) && (x.idError || x.nameError))
  if (urlIssue.value || showSecretError.value || invalid) {
    focusProblem(single)
    return false
  }
  return true
}
async function focusRow(index: number) {
  await nextTick()
  const input = dialog.value?.querySelectorAll<HTMLInputElement>('.idInput')[index]
  input?.focus({ preventScroll: true })
  reveal(input)
}
function addRow() {
  rows.value.push(makeRow())
  validating.value = false
  focusRow(count.value - 1)
}
function removeRow(index: number) {
  if (count.value <= 1) return
  rows.value.splice(index, 1)
  focusRow(Math.min(index, count.value - 1))
}
function entry(row: Row): ModelEntry {
  const { provider, protocol, url } = config.value
  return {
    provider, protocol, url: normalize(url), hasKey: !missingKey.value, group: category.value,
    checked: row.state === 'ok', id: row.id.trim(), name: row.name.trim() || row.id.trim(),
  }
}
function testRow(row: Row) {
  if (props.inspection) return props.inspection.test?.() ?? '无权测试该模型。'
  if (missingKey.value) return '缺少 API Key'
  return props.testIssue?.(entry(row), config.value.token)
    || (row.id.trim() === 'demo-fail' ? '连接失败，请检查模型 ID 后重试' : '')
}
let timer: number | undefined
function runTest(action: 'manual' | 'save', single?: Row) {
  if (!canTest.value || busy.value || (action === 'save' && (props.inspection || !props.submit))) return
  if (!props.inspection && !validate(action === 'manual', single)) return
  saving.value = action === 'save'
  if (!saving.value) showResults.value = true
  const targets = single ? [single] : rows.value
  for (const row of targets) row.state = 'running'
  timer = window.setTimeout(async () => {
    for (const row of targets) {
      row.issue = testRow(row)
      row.state = row.issue ? 'failed' : 'ok'
    }
    if (saving.value && !props.inspection && props.submit) {
      saving.value = false
      failure.value = props.submit(rows.value.map(entry), config.value.token) || ''
      if (!failure.value) return close()
      showResults.value = true
    }
    await nextTick()
    if (props.inspection) {
      dialog.value?.querySelector('.hint')?.scrollIntoView({ block: 'nearest' })
      return
    }
    const index = rows.value.findIndex(row => (!single || row === single) && row.state === 'failed')
    if (index >= 0) reveal(dialog.value?.querySelectorAll('.idInput')[index])
  }, 400)
}
function close() {
  clearTimeout(timer)
  dialog.value?.close()
  emit('close')
}
onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <dialog ref="dialog" aria-labelledby="editorTitle" class="modelDialog" :class="{ inspection: !!inspection }" @cancel.prevent="close">
    <header class="dialogHead">
      <span class="chip"><Cpu :size="23"/></span>
      <h2 id="editorTitle" tabindex="-1" autofocus>{{ inspection ? '查看模型配置' : initial ? '配置模型' : '接入模型' }}</h2>
      <span v-if="contextLabel" class="context">{{ contextLabel }}</span>
      <button class="icon close" aria-label="关闭" @click="close"><X :size="20"/></button>
    </header>
    <div class="body">
      <fieldset :disabled="busy" class="fields" aria-label="接入配置">
        <fieldset class="field modeHead tabField" :disabled="!!inspection">
          <span class="label">接入方式</span>
          <FilterTabs label="接入方式" :options="modes" v-model="mode"/>
        </fieldset>
        <label v-if="mode === 'preset'" class="field"><span class="label required">模型供应商</span>
          <span class="selectWrap"><select aria-label="模型供应商" :value="config.provider" :disabled="!!inspection" @change="selectProvider(($event.target as HTMLSelectElement).value as ModelProvider)">
            <option v-for="key in providers" :key="key" :value="key">{{ modelProviders[key].label }}</option>
          </select><ChevronDown v-if="!inspection"/></span>
        </label>
        <label v-else class="field"><span class="label required">API 协议</span>
          <span class="selectWrap"><select v-model="config.protocol" aria-label="API 协议" :disabled="!!inspection" @change="resetResults">
            <option v-for="(label, key) in modelProtocols" :key="key" :value="key">{{ label }}</option>
          </select><ChevronDown v-if="!inspection"/></span>
        </label>
        <label class="field"><span class="label required">API 地址</span>
          <input v-model="config.url" aria-label="API 地址" :readonly="!!inspection" :aria-invalid="validating && !!urlIssue" @input="changeUrl"
            :placeholder="inspection ? '未配置' : '填写基础地址，如 https://models.example.com/v1'" spellcheck="false">
          <small class="err" v-if="validating && urlIssue">{{ urlIssue }}</small>
        </label>
        <div v-if="inspection" class="field">
          <span class="label">API Key</span>
          <span class="keyMask" role="img" aria-label="API Key 已隐藏">{{ savedKeyMask }}</span>
        </div>
        <div v-else class="field">
          <label for="token" class="label">API Key</label>
          <span class="keyWrap" :class="{ hasSavedKey: config.hasKey }">
            <input id="token" aria-label="API Key" :aria-describedby="showSecretError ? 'keyError' : undefined" :type="visibleKey ? 'text' : 'password'" v-model="config.token"
              :aria-invalid="showSecretError" @input="resetResults" autocomplete="new-password" spellcheck="false"
              :placeholder="config.hasKey ? savedKeyMask : '输入 API Key'">
            <span v-if="!visibleKey && config.token" class="keyStars" aria-hidden="true">{{ '*'.repeat(config.token.length) }}</span>
            <button type="button" class="icon" :disabled="!config.token" :aria-label="visibleKey ? '隐藏密钥' : '显示密钥'" @click="visibleKey = !visibleKey">
              <component :is="visibleKey ? EyeOff : Eye" :size="17"/>
            </button>
          </span>
          <small v-if="showSecretError" id="keyError" class="err">测试前请填写 API Key</small>
        </div>
      </fieldset>

      <section class="models" aria-label="模型列表">
        <fieldset class="field categoryField tabField" :disabled="busy || !!initial"
          :title="initial && !inspection ? '已接入的模型保留原分类' : undefined">
          <span class="label required">模型分类</span>
          <FilterTabs label="模型分类" :options="modelCategoryOptions" v-model="category"/>
        </fieldset>
        <div class="modelGrid headings" aria-hidden="true">
          <span class="required">模型 ID</span><span>模型显示名称 <span v-if="!inspection" class="optional">（选填）</span></span>
          <span v-if="!initial" class="discardHead"></span>
          <span v-if="showResults" class="resultHead">测试结果</span>
        </div>
        <div class="modelRow modelGrid" :class="{ editing: initial }" v-for="(row, i) in rows" :key="row.key">
          <label class="field idField">
            <span class="mobileLabel required">模型 ID</span>
            <input class="idInput" v-model="row.id" :readonly="!!inspection" :disabled="busy" spellcheck="false" autocomplete="off"
              :aria-invalid="validating && !!mistakes[i].idError" :aria-label="'第' + (i+1) + '行模型 ID'" :placeholder="inspection ? '未配置' : '输入模型 ID'"
              @input="row.state = 'idle'">
            <small v-if="validating && mistakes[i].idError" class="err">{{ mistakes[i].idError }}</small>
            <small v-else-if="!inspection && row.state === 'failed'" class="err">{{ row.issue }}</small>
          </label>
          <label class="field nameField">
            <span class="mobileLabel">模型显示名称{{ inspection ? '' : '（选填）' }}</span>
            <input v-model="row.name" :readonly="!!inspection" :disabled="busy" :aria-invalid="validating && !!mistakes[i].nameError" :aria-label="'第' + (i+1) + '行模型显示名称'"
              :placeholder="inspection ? '' : '留空使用模型 ID'" maxlength="60" autocomplete="off">
            <small v-if="validating && mistakes[i].nameError" class="err">{{ mistakes[i].nameError }}</small>
          </label>
          <div v-if="!initial || showResults" class="rowActions">
            <button v-if="!initial" class="icon discard" :disabled="busy || count === 1" :aria-label="'移除第' + (i+1) + '行'"
              :title="count === 1 ? '至少保留一个模型' : '移除此行'" @click="removeRow(i)"><Trash2 :size="16"/></button>
            <button v-if="showResults" class="status" :class="row.state" :disabled="busy" :title="'测试第 ' + (i+1) + ' 行'"
              :aria-label="'测试第' + (i+1) + '行，' + resultLabels[row.state]" @click="runTest('manual', row)">
              <component :is="resultIcons[row.state]" :size="15"/>{{ resultLabels[row.state] }}
            </button>
          </div>
        </div>
        <div v-if="canTest" class="modelActions">
          <button v-if="!initial" class="btn theme-secondary addModel" :disabled="busy" @click="addRow"><Plus :size="17"/>添加模型</button>
          <button class="btn theme-secondary test" :disabled="busy" @click="runTest('manual')"><Cable :size="16"/>测试连接</button>
        </div>
      </section>
      <p v-if="!inspection || showResults" class="hint" aria-live="polite">
        <template v-if="busy"><LoaderCircle class="spin" :size="15"/>{{ saving ? '正在测试连接，完成后自动保存…' : '正在测试连接…' }}</template>
        <template v-else-if="showResults && checked === count"><CircleCheck class="ok" :size="16"/>{{ initial ? '连接测试通过。' : count + ' 个模型测试通过。' }}</template>
        <template v-else-if="failed"><CircleAlert class="failed" :size="16"/>{{ inspection ? rows[0].issue : initial ? '连接测试未通过，请检查接入信息。' : checked + ' 个通过，' + failed + ' 个未通过。保存时将重新测试。' }}</template>
        <template v-else><Info :size="15"/>保存时自动测试连接，未通过的模型将标为「待检测」。</template>
      </p>
    </div>
    <p v-if="failure" class="saveError err" role="alert">{{ failure }}</p>
    <footer class="dialogFoot">
      <button class="btn theme-secondary" @click="close">{{ inspection ? '关闭' : '取消' }}</button>
      <button v-if="!inspection" class="btn primary" :disabled="busy" @click="runTest('save')">
        <LoaderCircle v-if="saving" class="spin" :size="16"/>
        {{ canGrant ? '保存并授权' : count > 1 ? '保存 ' + count + ' 个模型' : '保存' }}
      </button>
    </footer>
  </dialog>
</template>

<style scoped src="./model-access.css"></style>
