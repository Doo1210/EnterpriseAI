<script setup lang="ts">
import { computed, ref } from 'vue'
import { Play, Tag, Info } from 'lucide-vue-next'
import './projectDialogs.css'
import { pluginTypes, typeKeys, type PluginType } from '@/pluginProjects'
import { destinations, targetFor, targetOptions } from '@/studioRuntime'
import { ElMessage } from 'element-plus'
import { useDevelopmentStore, type Project } from '@/stores/development'
import { entryIssue, latestVersion, versionIssue, versionOptions } from '@/studioReleases'

const { project } = defineProps<{ project: Project }>()
const emit = defineEmits<{
  debug: [entry: PluginType]
  created: []
}>()
const titles = { debug: '运行并调试', create: '创建版本' }
const icons = { debug: Play, create: Tag }
const actions = { debug: '开始调试', create: '创建版本' }
const mode = ref<keyof typeof titles>('debug')
const visible = ref(false)
const entry = ref<PluginType>()
const note = ref('')
const target = ref('')
const args = ref('')
const store = useDevelopmentStore()
const version = ref('')
const failure = ref('')
const building = ref(false)
const creating = computed(() => mode.value === 'create')
const entryWarning = computed(() => creating.value && entry.value
  ? entryIssue(entry.value, store.bundleVersions(project)) : '')
const latest = ref<string>()
const bumps = computed(() => versionOptions(latest.value))
const invalid = computed(() => versionIssue(version.value.trim(), latest.value))
const tested = computed(() => !project.debugRelease && Object.keys(project.debugSource).length > 0
  && Object.keys(project.source).length === Object.keys(project.debugSource).length
  && Object.entries(project.source).every(([key, text]) => project.debugSource[key] === text)
  && entry.value === project.type)

function open(action: keyof typeof titles) {
  mode.value = action
  entry.value = project.type === 'draft' ? undefined : project.type
  target.value = project.debugger.target
  args.value = project.debugger.args
  if (!creating.value) entry.value = project.debugger.entry ?? entry.value
  failure.value = ''
  if (creating.value) {
    entry.value ??= project.releases[0]?.snapshot.type
    note.value = ''
    latest.value = latestVersion(store.bundleVersions(project))
    version.value = bumps.value[0].value
  }
  visible.value = true
}
defineExpose({ open })

async function confirm() {
  if (building.value || !entry.value || (creating.value && (invalid.value || !note.value.trim()))) return
  if (creating.value) {
    building.value = true
    try {
      await store.createVersion(project, entry.value, version.value.trim(), note.value)
      emit('created')
      ElMessage.success('已创建版本 v' + version.value.trim() + '，可下载离线包或提交至企业')
    } catch (e) {
      failure.value = (e as Error).message
      return
    } finally {
      building.value = false
    }
  } else {
    project.debugger.target = targetFor(project,entry.value, target.value)
    project.debugger.args = args.value
    emit('debug', entry.value)
  }
  visible.value = false
}
</script>

<template>
  <el-dialog v-model="visible" :title="titles[mode]" class="project-dialog" width="min(550px,94vw)" align-center
    append-to-body destroy-on-close :close-on-click-modal="false" :show-close="!building" :close-on-press-escape="!building">
    <template #header="{ titleId }">
      <h2 :id="titleId" class="dialog-title"><component :is="icons[mode]" :size="18" />{{ titles[mode] }}</h2>
    </template>
    <div class="delivery" :inert="building">
      <div class="summary">
        <strong>{{ project.name }}</strong>
        <p v-if="mode === 'debug'">开发版仅在你的个人 dsh 中模拟运行。停止调试后自动移除临时入口。</p>
        <p v-else>{{ project.bundle }} · {{ latest ? '上一版本 v' + latest : '尚未创建版本' }}</p>
      </div>
      <template v-if="creating">
        <div>
          <h3>版本号 <b>*</b></h3>
          <el-input v-model="version" aria-label="版本号" placeholder="例如 1.0.0" maxlength="32" autofocus @input="failure = ''">
            <template #prefix>v</template>
          </el-input>
          <p v-if="invalid" role="alert" class="form-error">{{ invalid }}</p>
          <div v-if="latest" class="chips bumps">
            <button v-for="option in bumps" :key="option.label" type="button" :aria-pressed="version === option.value"
              @click="version = option.value; failure = ''">{{ option.label }} {{ option.value }}</button>
          </div>
        </div>
        <div>
          <h3>更新说明 <b>*</b></h3>
          <el-input v-model="note" aria-label="更新说明" type="textarea" placeholder="说明本次新增、改进或修复的内容" :rows="3" maxlength="400" resize="none" show-word-limit />
        </div>
      </template>
      <div>
        <h3>插件类型 <b>*</b> <span>{{ creating ? '单选，仅对本版本生效' : '单选' }}</span></h3>
        <div class="chips" role="group" aria-label="插件类型">
          <button v-for="key in typeKeys" :key="key" type="button"
            :aria-pressed="entry === key" @click="entry = key">
            <component :is="pluginTypes[key].icon" :size="15" />{{ pluginTypes[key].name }}
          </button>
        </div>
        <p v-if="entryWarning" class="entry-warning" role="status">{{ entryWarning }}</p>
        <p v-else-if="entry && entry !== project.type && project.type !== 'draft'" class="entry-warning">
          清单中为「{{ pluginTypes[project.type].name }}」。{{ creating ? '该版本将使用新类型，建议先重新调试。' : '启动后将同步修改 manifest.json 中的类型。' }}
        </p>
        <p v-else>{{ entry ? pluginTypes[entry].hint : '请选择插件在平台中的使用方式。' }}</p>
      </div>
      <template v-if="!creating && entry">
        <div class="mount"><span>挂载位置</span><strong>{{ destinations[entry].mount }}</strong></div>
        <div class="fields">
          <div><h3>调试目标</h3>
            <el-select :model-value="targetFor(project,entry,target)" aria-label="调试目标" @change="target = $event">
              <el-option v-for="option in targetOptions(project,entry)" :key="option" :value="option" :label="option" />
            </el-select>
          </div>
          <div><h3>调试参数 <span>可选</span></h3>
            <el-input v-model="args" aria-label="调试参数" placeholder="例如 --verbose" clearable />
          </div>
        </div>
      </template>
      <div v-if="creating" class="notice">
        <Info :size="15" /><span>{{ tested ? '' : '当前修改尚未调试。' }}系统用当前代码构建离线包，跳过未应用的 AI 建议。构建成功后，系统为代码快照添加版本标签{{ invalid ? '' : ' v' + version.trim() }}，该版本不可覆盖。</span>
      </div>
      <p v-if="failure" role="alert" class="form-error">{{ failure }}</p>
    </div>
    <template #footer>
      <el-button :disabled="building" @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="building" :disabled="!entry || (creating && (!!invalid || !note.trim()))" @click="confirm">{{ building ? '构建中' : actions[mode] }}</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.fields { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr)); gap:14px; }
.fields > div { min-width:0; }
.mount { display:flex; gap:16px; color:var(--muted); align-items:baseline; background:var(--surface-muted); border-radius:8px; padding:12px; }
.mount span { flex:none; }
.mount strong { font-size:13px; font-weight:500; color:var(--text); }
.delivery { display:grid; gap:20px; color:var(--text); font-size:13px; overflow-wrap:anywhere; }
.delivery > * { min-width:0; }
strong { font-size:15px; }
p, h3 span { margin:6px 0 0; color:var(--muted); font-size:12px; font-weight:400; line-height:1.6; }
h3 { margin:0 0 8px; font-size:13px; font-weight:600; }
h3 span { margin-left:4px; }
.chips { display:flex; flex-wrap:wrap; gap:8px; }
.chips button { display:inline-flex; align-items:center; justify-content:center; gap:5px; border:1px solid var(--line); padding:7px 10px; border-radius:7px; background:var(--surface); font-size:13px; color:var(--text-secondary); }
.chips button:hover, .chips button[aria-pressed=true] { color:var(--accent); border-color:var(--accent); background:var(--soft); }
.delivery h3 b { color:var(--palette-red); }
.delivery .bumps { margin-top:9px; }
.delivery .bumps button { font-size:12px; padding:5px 9px; }
.delivery .form-error { margin-top:6px; color:var(--palette-red); }
.entry-warning { color:var(--el-color-warning-dark-2); }
.notice { display:flex; align-items:flex-start; gap:7px; padding:10px 12px; border-radius:8px; background:var(--surface-muted); color:var(--muted); font-size:12px; }
.notice svg { flex:none; margin-top:2px; }
</style>
