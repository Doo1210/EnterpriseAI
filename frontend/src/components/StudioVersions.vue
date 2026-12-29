<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import {
  Check, CircleCheck, Copy, Download, Ellipsis, FileText, Info, LoaderCircle, Package, Play, Plus, Tag, Terminal, Upload,
} from 'lucide-vue-next'
import { ElMessage } from 'element-plus'
import { useDevelopmentStore, type Project } from '@/stores/development'
import { pluginTypes, projectLink, suggestedProjectName, downloadProjectFile } from '@/pluginProjects'
import { usePlatformStore } from '@/stores/platform'
import { offlineFileName, submissionIssue, type StudioRelease } from '@/studioReleases'
import './projectDialogs.css'

const { project } = defineProps<{ project: Project }>()
const emit = defineEmits<{ create: []; run: [version: StudioRelease] }>()
const store = useDevelopmentStore()
const router = useRouter()
const versions = computed(() => store.bundleVersions(project))
const installed = computed(() => versions.value.find(item => item.status === '已安装')?.snapshot.version)
const dialogs = {
  info: { title: '版本详情', icon: FileText },
  submit: { title: '提交至企业', icon: Upload },
  logs: { title: '构建日志', icon: Terminal },
  copy: { title: '基于版本创建副本', icon: Copy },
}
const mode = ref<keyof typeof dialogs>('info')
const visible = ref(false)
const selected = shallowRef<StudioRelease>()
const current = computed(() => selected.value?.snapshot)
const name = ref('')
const error = ref('')
const projects = computed(() => store.forMember(usePlatformStore().currentUser.id).projects)
const duplicate = computed(() => projects.value.some(item => item.name === name.value.trim()))
function format(at: number) {
  const d = new Date(at)
  const pad = (n: number) => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
}
function open(item: StudioRelease, next: keyof typeof dialogs) {
  selected.value = item
  mode.value = next
  error.value = ''
  if (next === 'copy') name.value = suggestedProjectName(project.name + ' v' + item.snapshot.version, projects.value)
  visible.value = true
}
function confirm() {
  const item = selected.value
  if (!item) return
  const s = item.snapshot
  try {
    if (mode.value === 'copy') {
      if (!name.value.trim() || duplicate.value) return
      const copy = store.addProject({ name: name.value.trim(), bundle: s.bundle, description: s.description,
        type: s.type, bom: s.bom }, s)
      void router.push(projectLink(copy.id))
    } else if (mode.value === 'submit') {
      store.submitVersion(project, item)
      ElMessage.success('已记录 v' + s.version + ' 的提交')
    }
    visible.value = false
  } catch (e) { error.value = (e as Error).message }
}
function downloadManifest({ snapshot }: StudioRelease) {
  downloadProjectFile(new File([snapshot.artifact], snapshot.bundle + '-' + snapshot.version + '.bundle.json',
    { type: 'application/json' }))
  ElMessage.success('已下载 v' + snapshot.version + ' 的 Bundle 清单')
}
const downloading = shallowRef<StudioRelease>()
async function download(item: StudioRelease) {
  if (downloading.value) return
  downloading.value = item
  try {
    const { buildOfflinePackage } = await import('@/studioOffline')
    if (!store.canAccess(project) || !project.releases.includes(item)) throw Error('此版本已不可用。')
    downloadProjectFile(buildOfflinePackage(item.snapshot))
    ElMessage.success(item.snapshot.tag + ' 离线包已开始下载，解压后可导入 bundle.json')
  } catch (e) {
    ElMessage.error((e as Error).message)
  } finally {
    downloading.value = undefined
  }
}
</script>

<template>
  <section class="versions" aria-label="版本管理">
    <div class="content">
      <header>
        <div>
          <h2>版本管理 <small>{{ project.releases.length }}</small></h2>
          <p class="subtitle">{{ project.name }}<span v-if="installed">企业已安装 v{{ installed }}</span></p>
        </div>
        <button class="theme-primary create" @click="emit('create')"><Plus :size="15" />创建版本</button>
      </header>
      <div v-if="!project.releases.length" class="empty">
        <Package :size="34" :stroke-width="1.4" />
        <strong>还没有版本</strong>
        <p>调试完成后，创建第一个版本。<br />构建成功后可下载离线包或提交至企业。</p>
      </div>
      <ol v-else>
        <li v-for="item in project.releases" :key="item.snapshot.version" :aria-label="'v' + item.snapshot.version">
          <div class="marker"><Tag :size="15" /></div>
          <div class="record">
            <div class="row">
              <button class="version-link" :aria-label="'查看 ' + item.snapshot.tag + ' 版本详情'" @click="open(item, 'info')">{{ item.snapshot.tag }}</button>
              <span class="badge" :data-status="item.status">{{ item.status }}</span>
              <div class="actions">
                <button class="delivery-action" :title="'下载离线包 · ' + offlineFileName(item.snapshot)"
                  :aria-label="'下载 ' + item.snapshot.tag + ' 离线包'" :disabled="!!downloading" @click="download(item)">
                  <LoaderCircle v-if="downloading === item" class="is-loading" :size="14" /><Download v-else :size="14" />下载离线包
                </button>
                <button v-if="!submissionIssue(item, versions)" class="delivery-action submit" @click="open(item, 'submit')"><Upload :size="14" />提交至企业</button>
                <el-dropdown trigger="click" placement="bottom-end" :show-arrow="false" :offset="5" popper-class="studio-more-menu">
                  <button class="icon-button" :aria-label="'v' + item.snapshot.version + ' 更多操作'" title="更多操作"><Ellipsis :size="17" /></button>
                  <template #dropdown>
                    <el-dropdown-menu>
                      <el-dropdown-item :icon="FileText" @click="open(item, 'info')">版本详情</el-dropdown-item>
                      <el-dropdown-item :icon="Terminal" @click="open(item, 'logs')">构建日志</el-dropdown-item>
                      <el-dropdown-item divided :icon="Play" @click="emit('run', item)">运行此版本</el-dropdown-item>
                      <el-dropdown-item :icon="FileText" @click="downloadManifest(item)">仅下载清单（JSON）</el-dropdown-item>
                      <el-dropdown-item :icon="Copy" @click="open(item, 'copy')">基于此版本创建副本</el-dropdown-item>
                      <el-dropdown-item v-if="item.status === '未提交'" divided :icon="Upload"
                        :disabled="!!submissionIssue(item, versions)" @click="open(item, 'submit')">提交至企业</el-dropdown-item>
                    </el-dropdown-menu>
                  </template>
                </el-dropdown>
              </div>
            </div>
            <p class="note">{{ item.snapshot.note }}</p>
            <div class="metadata">
              <span>{{ pluginTypes[item.snapshot.type].name }}</span>
              <span>{{ item.snapshot.author }}</span><time :datetime="new Date(item.snapshot.createdAt).toISOString()">{{ format(item.snapshot.createdAt) }}</time>
              <button @click="open(item, 'logs')" title="查看构建日志"><CircleCheck :size="13" />构建成功</button>
            </div>
            <p v-if="item.status === '未提交' && submissionIssue(item, versions)" class="reason">{{ submissionIssue(item, versions) }}</p>
          </div>
        </li>
      </ol>
    </div>
  </section>

  <el-dialog v-model="visible" :title="dialogs[mode].title" class="project-dialog" width="min(510px,94vw)"
    align-center append-to-body destroy-on-close :close-on-click-modal="mode === 'info' || mode === 'logs'">
    <template #header="{ titleId }">
      <h2 :id="titleId" class="dialog-title"><component :is="dialogs[mode].icon" :size="18" />{{ dialogs[mode].title }}</h2>
    </template>
    <div v-if="selected && current" class="detail">
      <div class="identity">
        <span class="package"><Package :size="20" /></span>
        <div><strong>{{ current.name }} <span>v{{ current.version }}</span></strong><small>{{ current.bundle }}</small></div>
        <span class="badge" :data-status="selected.status">{{ selected.status }}</span>
      </div>
      <template v-if="mode === 'copy'">
        <label><span class="field-title">项目名称</span>
          <el-input v-model="name" aria-label="项目名称" maxlength="24" show-word-limit autofocus @keydown.enter.prevent="!$event.isComposing && confirm()" />
        </label>
        <p v-if="duplicate" class="form-error" role="alert">项目名称已存在，请换一个名称。</p>
        <p class="hint">使用此版本的源码创建独立项目，保留插件标识，不复制会话和版本历史。</p>
      </template>
      <template v-else-if="mode === 'logs'">
        <div class="log-title"><CircleCheck :size="15" />构建成功 <time>{{ format(current.createdAt) }}</time></div>
        <div class="logs"><div v-for="line in current.logs" :key="line"><Check :size="14" />{{ line }}</div></div>
        <p class="hint">浏览器本地转译并打包入口及其静态依赖，不执行代码或安装外部模块。</p>
      </template>
      <template v-else>
        <dl>
          <template v-if="mode === 'info'">
            <dt>创建记录</dt><dd>{{ current.author }} · {{ format(current.createdAt) }}</dd>
            <dt>源码快照</dt><dd>{{ Object.keys(current.source).length }} 个文件</dd>
            <dt>离线包</dt><dd>{{ offlineFileName(current) }}</dd>
          </template>
          <template v-else>
            <dt>提交类型</dt><dd>{{ installed ? '版本升级' : '首次提交' }}</dd>
            <dt>企业当前版本</dt><dd>{{ installed ? 'v' + installed : '未安装' }}</dd>
          </template>
          <dt>插件类型</dt><dd>{{ pluginTypes[current.type].name }}</dd>
          <template v-if="selected.submittedAt"><dt>提交时间</dt><dd>{{ format(selected.submittedAt) }}</dd></template>
          <dt>更新说明</dt><dd>{{ current.note }}</dd>
        </dl>
        <div v-if="mode === 'submit'" class="checks">
          <span><CircleCheck :size="14" />版本号符合要求</span><span><CircleCheck :size="14" />Bundle 清单已校验</span>
        </div>
        <div v-if="mode === 'submit'" class="notice"><Info :size="16" />提交内容以 v{{ current.version }} 为准，不包含后续修改。本次操作只更新「开发」中的记录，不发送到企业后台。</div>
        <div v-else class="notice"><Info :size="16" /><span>离线包包含此版本的运行文件、清单和交付说明。客户解压后，可在「插件管理」导入 bundle.json 进行预检。下载不影响企业提交状态。</span></div>
      </template>
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
    </div>
    <template v-if="selected" #footer>
      <el-button @click="visible = false">{{ mode === 'logs' || mode === 'info' ? '关闭' : '取消' }}</el-button>
      <el-button v-if="mode === 'copy'" type="primary" :disabled="!name.trim() || duplicate" @click="confirm">创建并打开</el-button>
      <el-button v-else-if="mode === 'submit'" type="primary" @click="confirm">确认提交</el-button>
      <template v-else-if="mode === 'info'">
        <el-button :icon="Download" :loading="downloading === selected" :disabled="!!downloading"
          :type="submissionIssue(selected, versions) ? 'primary' : 'default'" @click="download(selected)">下载离线包</el-button>
        <el-button v-if="!submissionIssue(selected, versions)" type="primary" @click="open(selected, 'submit')">提交至企业</el-button>
      </template>
    </template>
  </el-dialog>
</template>

<style scoped>
.versions { container-type:inline-size; flex:1; min-height:0; overflow:auto; color:var(--text); font-size:13px; }
.content { max-width:800px; margin:auto; padding:26px clamp(14px,5cqw,42px); }
header,.row,.metadata,.identity,.log-title { display:flex; align-items:center; gap:10px; }
header { justify-content:space-between; margin-bottom:16px; padding-bottom:18px; border-bottom:1px solid var(--line); }
header > div,.identity > div { min-width:0; overflow-wrap:anywhere; }
h2 { display:flex; align-items:center; gap:9px; margin:0; font-size:18px; font-weight:630; }
h2 small { font-size:12px; font-weight:500; color:var(--muted); background:var(--surface-muted); padding:2px 7px; border-radius:6px; }
p { margin:0; line-height:1.65; }
.subtitle,.metadata,.reason { font-size:12px; color:var(--muted); }
.subtitle { margin-top:5px; }
.subtitle span::before { content:'·'; margin:0 7px; }
.create,.delivery-action,.metadata button { display:inline-flex; align-items:center; gap:5px; white-space:nowrap; flex:none; }
.create { height:32px; border-radius:7px; padding:0 12px; font-size:13px; }
.empty { display:grid; justify-items:center; gap:10px; padding:clamp(22px,6vh,65px) 0; color:var(--muted); text-align:center; }
.empty strong { font-size:15px; font-weight:600; color:var(--text); }
ol { padding:0; margin:0; list-style:none; }
li { display:flex; gap:15px; position:relative; padding-bottom:26px; }
li:not(:last-child)::before { content:""; width:1px; background:var(--line); position:absolute; top:34px; bottom:5px; left:14px; }
.marker,.package { display:grid; place-items:center; flex:none; width:29px; height:29px; border-radius:9px; color:var(--muted); background:var(--surface-muted); }
li:first-child .marker,.package { color:var(--accent); background:var(--soft); }
.record { min-width:0; flex:1; }
.row { min-height:29px; gap:8px; flex-wrap:wrap; }
.actions { display:flex; align-items:center; gap:4px; margin-left:auto; }
.version-link,.delivery-action,.metadata button { padding:0; background:none; border:0; color:inherit; font-size:inherit; }
.version-link { font-size:15px; font-weight:630; overflow-wrap:anywhere; }
.delivery-action { font-size:12px; padding:5px 7px; border-radius:6px; color:var(--text-secondary); }
.submit,.version-link:hover,.metadata button:hover { color:var(--accent); }
.delivery-action:hover { background:var(--soft); color:var(--accent); }
.delivery-action:disabled { opacity:.65; cursor:wait; }
.versions .icon-button { width:27px; height:27px; border-radius:6px; padding:0; }
.badge { white-space:nowrap; font-size:11px; line-height:19px; padding:0 7px; background:var(--surface-muted); color:var(--muted); border-radius:5px; }
.badge[data-status=未提交] { background:#fff4e2; color:#975e13; }
.badge[data-status=已安装] { background:#e5f7ee; color:#177454; }
.badge[data-status=已提交] { background:var(--soft); color:var(--accent); }
.note { white-space:pre-wrap; overflow-wrap:anywhere; color:var(--text-secondary); margin:5px 0 8px; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden; }
.metadata { flex-wrap:wrap; gap:4px 12px; }
.metadata button svg,.logs svg,.log-title { color:#208160; }
.reason { margin-top:6px; }
.detail { font-size:13px; color:var(--text-secondary); }
.identity { padding-bottom:16px; margin-bottom:16px; border-bottom:1px solid var(--line); }
.identity .package { width:39px; height:39px; }
.identity strong { font-size:15px; color:var(--text); font-weight:600; }
.identity small { display:block; color:var(--muted); font-size:12px; }
.identity .badge,.log-title time { margin-left:auto; }
dl { display:grid; grid-template-columns:86px minmax(0,1fr); gap:11px; margin:0 0 18px; }
dt,.log-title time { color:var(--muted); }
dd { margin:0; white-space:pre-wrap; }
.checks,.checks span { display:flex; align-items:center; gap:5px; flex-wrap:wrap; }
.checks { gap:6px 20px; color:var(--text-secondary); font-size:12px; margin:0 0 14px; }
.checks svg { color:#208160; }
.notice,.logs div { display:flex; gap:8px; align-items:flex-start; }
.notice,.logs { padding:12px; font-size:12px; line-height:1.7; border-radius:8px; background:var(--surface-muted); }
.notice svg,.logs svg { flex:none; margin-top:3px; }
.logs { margin-top:10px; display:grid; gap:6px; }
.detail .form-error { margin-top:10px; }
@media (max-width: 359px) {
  .project-dialog .el-dialog__footer .el-button { min-width:0; padding-inline:7px; }
}
@container (max-width: 440px) {
  .marker,li:not(:last-child)::before { display:none; }
  .content { padding:16px 14px; }
  .subtitle span { display:block; }
  .subtitle span::before { display:none; }
  .row { gap:5px; }
  .metadata { gap:5px 9px; }
  .delivery-action { padding-inline:3px; }
  .create { padding-inline:9px; }
}
@container (max-width: 360px) {
  .actions { margin-left:0; width:100%; }
  .actions :deep(.el-dropdown) { margin-left:auto; }
}
</style>
