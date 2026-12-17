<script setup>
import { computed, ref, onMounted, nextTick } from 'vue'
import { Plus, UsersRound, Search, X, Pencil, Trash2, Layers3, CircleCheck, ChevronRight } from 'lucide-vue-next'
import { resourceIcons } from '@/resourceNavigation'
import { modelCategories } from '@/modelConfiguration'
import FilterTabs from '@/components/FilterTabs.vue'
import ListPagination from '@/components/ListPagination.vue'
import { useListPaging } from '@/useListPaging'
import { sectors, scopes, recipients, exampleRows, initialModels, capabilities, grantable } from './models'
import ModelAccessForm from '@/components/ModelAccessForm.vue'

const Cpu = resourceIcons.模型
const records = ref(initialModels())
let serial = records.value.length
const space = ref('org')
const admin = computed(() => space.value === 'org')
const review = computed(() => space.value === 'review')
const portal = computed(() => space.value === 'office')
const scope = ref('all')
const removed = ref(new Set())
const queries = ref({ office: '', org: '', review: '' })
const query = computed({ get: () => queries.value[space.value], set: v => queries.value[space.value] = v })
const managed = computed(() => records.value.filter(item => item.org === admin.value))
const visible = computed(() => records.value.filter(item => {
  if (admin.value && !item.org) return false
  if (!admin.value && item.org && (!item.members.includes('林知远') || removed.value.has(item.uid))) return false
  if (portal.value && (item.org ? scope.value === 'own' : scope.value === 'shared')) return false
  return [item.name, item.id, modelCategories[item.group].label].some(s => s.toLowerCase().includes(query.value.trim().toLowerCase()))
}))
const paging = useListPaging({
  directory: () => space.value, total: () => visible.value.length, filters: () => [query.value, portal.value ? scope.value : ''],
})
const form = ref(null)
const defaultModel = ref(null)
const detail = ref(null)
const selected = ref(null)
const view = ref('')
const grants = ref([])
const recent = ref([])
const message = ref('')
let timeout
function note(value) {
  message.value = value
  clearTimeout(timeout)
  timeout = setTimeout(() => { message.value = '' }, 4400)
}
function openForm(item = null, example = false) {
  message.value = ''
  if (item && (review.value || (portal.value && item.org))) {
    const { id, name, provider, protocol, url, group } = item
    form.value = { inspection: {
      model: { id, name, provider, protocol, url, group },
      personal: !item.org,
      test: review.value ? undefined : () => {
        if (!item.members.includes('林知远') || removed.value.has(item.uid)) return '当前账号无权测试该模型。'
        return item.checked ? '' : '连接测试未通过，请联系管理员检查企业模型。'
      },
    } }
    return
  }
  form.value = { item, example }
}
function openInfo(item, mode) {
  message.value = ''
  selected.value = item
  view.value = mode
  grants.value = [...item.members]
  if (!detail.value.open) detail.value.showModal()
}
function closeInfo() {
  detail.value.close()
  selected.value = null
}
function assign() {
  if (!selected.value.members.includes('林知远') && grants.value.includes('林知远')) removed.value.delete(selected.value.uid)
  selected.value.members = [...grants.value]
  closeInfo()
  note('已保存该模型的授权')
}
function removeModel() {
  if (defaultModel.value === selected.value.uid) defaultModel.value = null
  const shared = selected.value.org
  if (shared) removed.value.add(selected.value.uid)
  else records.value = records.value.filter(x => x.uid !== selected.value.uid)
  closeInfo()
  note(shared ? '已移除模型' : '已删除个人模型')
}
function save(items) {
  const startGrant = admin.value && items.length === 1 && grantable(items[0])
  const editing = form.value.item
  form.value = null
  if (editing) {
    Object.assign(editing, items[0])
    note('已保存「' + editing.name + '」' + (editing.checked ? '' : '，待检测'))
    return
  }
  const added = items.map(x => ({ ...x, uid: ++serial, org: admin.value, members: [] }))
  records.value.unshift(...added)
  recent.value = added.map(x => x.uid)
  query.value = ''
  if (!admin.value) scope.value = 'own'
  paging.go(1)
  if (startGrant) {
    nextTick(() => openInfo(records.value[0], 'grant'))
    return
  }
  const pending = added.filter(x => !x.checked).length
  note('已保存 ' + added.length + ' 个模型' + (pending ? '，其中 ' + pending + ' 个待检测' : '') + (admin.value && grantable(added[0]) ? '。可在卡片上分别授权。' : ''))
}
onMounted(() => openForm(null, true))
</script>

<template>
  <header class="top">
    <div class="brand"><span><Layers3 :size="20"/></span>企业 AI 应用中台</div>
    <FilterTabs label="切换入口" v-model="space" :options="sectors" @update:model-value="message = ''"/>
    <div class="profile"><span>林</span>林知远</div>
  </header>
  <main>
    <div class="path">
      {{ portal ? '工作门户' : '管理后台' }} <ChevronRight :size="14"/>
      {{ portal ? '资源库' : review ? '用户管理' : 'Agent 资源' }}
      <template v-if="review"><ChevronRight :size="14"/>查看资源 · 林知远</template>
    </div>
    <div class="catalogTitle">
      <h1>模型</h1>
      <span v-if="review" class="dim">仅可查看模型配置</span>
      <button v-else class="btn primary" @click="openForm()"><Plus :size="17"/>接入模型</button>
    </div>
    <div class="tools">
      <FilterTabs v-if="portal" v-model="scope" :options="scopes" label="归属范围" />
      <label class="search"><Search :size="16"/><input v-model="query" aria-label="搜索模型" placeholder="搜索模型名称或 ID">
        <button v-if="query" class="icon" aria-label="清除搜索" @click="query = ''"><X :size="15"/></button>
      </label>
      <span class="dim">{{ visible.length }} 个模型</span>
      <button v-if="!review" class="link load" @click="openForm(null, true)">载入预设模型</button>
    </div>
    <section :ref="paging.bind" class="catalog" aria-label="模型目录">
      <article v-for="item in paging.slice(visible)" :key="item.uid" class="entry" :class="{fresh: recent.includes(item.uid)}" data-list-item>
        <button type="button" class="cardBody" aria-haspopup="dialog" @click="openForm(item)">
          <span class="cardInfo">
            <span class="chip"><Cpu :size="21"/></span>
            <span class="info"><strong>{{ item.name }}</strong><span v-if="item.name !== item.id">{{ item.id }}</span></span>
          </span>
          <span class="strip"><span>{{ capabilities(item) || modelCategories[item.group].label }}</span>
            <span v-if="!item.checked" class="pending">待检测</span>
            <span v-if="admin" class="people"><UsersRound :size="14"/>已授权 {{ item.members.length }} 人</span>
            <span v-else-if="item.org" class="people">企业组织 授权</span>
          </span>
        </button>
        <div class="cardBtns" v-if="!review">
          <button v-if="admin && grantable(item)" class="link" @click="openInfo(item, 'grant')">管理授权</button>
          <span v-if="admin && !grantable(item)" class="dim">由业务模块管理使用范围</span>
          <button v-if="admin || !item.org" class="link" @click="openForm(item)"><Pencil :size="14"/>配置</button>
          <button v-if="portal && item.checked && item.group === 'chat'" class="link" :disabled="defaultModel === item.uid"
            @click="defaultModel = item.uid">{{ defaultModel === item.uid ? '本人默认' : '设为默认' }}</button>
          <button v-if="portal && item.org" class="link danger" @click="openInfo(item, 'remove')">移除模型</button>
          <button v-else-if="portal" class="icon danger" :aria-label="'删除' + item.name" @click="openInfo(item, 'delete')"><Trash2 :size="15"/></button>
        </div>
      </article>
      <p v-if="!visible.length" class="empty">{{ query ? '没有匹配的模型' : '暂无模型' }}</p>
    </section>
    <ListPagination :paging="paging"/>
  </main>
  <ModelAccessForm v-if="form?.inspection" :inspection="form.inspection" @close="form = null"/>
  <ModelAccessForm v-else-if="form" :item="form.item" :samples="form.example ? exampleRows : undefined"
    :admin="admin" :catalog="managed" :submit="save" @close="form = null"/>
  <dialog ref="detail" class="smallDialog" @cancel.prevent="closeInfo" aria-labelledby="infoTitle">
    <template v-if="selected">
      <header class="dialogHead">
        <h2 id="infoTitle">{{ { delete: '删除个人模型', remove: '移除模型', grant: '管理授权' }[view] }}</h2>
        <button class="icon" aria-label="关闭" @click="closeInfo"><X :size="19"/></button>
      </header>
      <div class="body">
        <template v-if="view === 'grant'">
          <h3>{{ selected.name }}</h3>
          <p class="summary">选择可使用该模型的成员。</p>
          <p v-if="!selected.checked" class="notice">本模型待检测，测试通过后可新增授权。</p>
          <label v-for="name in recipients" :key="name" class="user">
            <input type="checkbox" v-model="grants" :value="name" :disabled="!selected.checked && !selected.members.includes(name)">
            {{ name }}{{ name === '林知远' ? '（当前账号）' : '' }}
          </label>
        </template>
        <p v-else-if="view === 'delete'">确认删除「{{ selected.name }}」及其个人接入配置？</p>
        <p v-else-if="view === 'remove'">确认从本人的资源库和后续选模范围移除「{{ selected.name }}」？其他成员的使用权不受影响。</p>
      </div>
      <footer class="dialogFoot">
        <button class="btn" @click="closeInfo">取消</button>
        <button v-if="view === 'grant'" class="btn primary" @click="assign">保存权限</button>
        <button v-else-if="view === 'delete' || view === 'remove'" class="btn bad" @click="removeModel">{{ view === 'delete' ? '确认删除' : '确认移除' }}</button>
      </footer>
    </template>
  </dialog>
  <div v-if="message" role="status" class="toast"><CircleCheck :size="18"/>{{ message }}</div>
</template>
