<script setup>
import {ref,reactive,computed,onMounted,onUnmounted,nextTick} from 'vue'
import {LibraryBig,House,ChevronRight,ChevronDown,ChevronLeft,Check,Plus,X,ArrowUp,ArrowRight,Grid2X2,MessageSquare,PanelBottom,PanelLeft,Search,Play,Tags,Save,CircleCheck,FlaskConical,GitBranch,History,RotateCcw,List,SquarePen,Files,Sparkles,Network,Download,Settings,ArrowUpRight} from 'lucide-vue-next'
import {defaultSettings, threadName} from '@/stores/development'
import {useStudioLayout} from '@/useStudioLayout'
import StudioThreads from '@/components/StudioThreads.vue'
import StudioLayouts from '@/components/StudioLayouts.vue'
import StudioDivider from '@/components/StudioDivider.vue'
import {resourceIcons,extensionMenuIcon} from '@/resourceNavigation'
import WorkflowEditor from './WorkflowEditor.vue'
import {clone,examples,order,types,abilityKinds,starter,create,hash,assemble,validate,testSuite,issue,fromText} from './project.mjs'
import {display,promptExamples} from './proposals.mjs'
import '@/views/development.css'
import { buildThread, previewWorkspace, projectRow } from './workspace.mjs'
import ProjectPlan from './ProjectPlan.vue'
import { planResources, planSample } from './scenarioReuse.mjs'
import { planObjects, updatedSample, updateSelections } from './planChanges.mjs'
import DebugPanel from './DebugPanel.vue'
import { useProjectDebug } from './useProjectDebug.mjs'
import ConversationChat from './ConversationChat.vue'
import ConversationTrace from './ConversationTrace.vue'
import { useConversationDebug } from './useConversationDebug.mjs'
import { inferEntry } from './debug.mjs'
import ObjectEditor from './ObjectEditor.vue'
import { blankObject, descriptions, objectIssue, dependencies, describe, samples, mounts } from './objects.mjs'
import { downloadProject } from './projectFile.mjs'

const props = defineProps({
  workspace: Object,
  projectResources: Function,
  catalog: { type:Array, default:()=>[] },
  assistantEditor: { type:Object, required:true },
  initialLayout: { type: String, default: 'editor' },
})
const emit = defineEmits(['home'])
const session = props.workspace || previewWorkspace(props.initialLayout)
const process = session.project.template === 'process'
const { pool, saved, links, savedLinks, project, tabs, active, fold, versions, debug, mode, search, finding } = session
const icons={assistant:resourceIcons.助理,skill:resourceIcons.技能,tool:resourceIcons.工具,flow:extensionMenuIcon('workflow'),plugin:resourceIcons.能力扩展}
const lookup=(rows,id)=>rows.find(r=>r.id===id)
const graph=computed(()=>assemble(pool.value,links))
const source=id=>lookup(pool.value,id)
const live=computed(()=>assemble(saved.value,savedLinks.value))
const thread=computed(()=>project.threads[project.currentThread])
const planRow=computed(()=>projectRow(session))
const showPlan=computed(()=>!!project.plan && project.showPlan)
const planAssistant=computed(()=>source(project.plan?.assistantId))
const resourcesInPlan=computed(()=>planResources(project.plan,planAssistant.value,props.projectResources))
// 导入项目配置不包含开发会话，仍按当前账号的可用目录显示工具名。
const toolReferences=computed(()=>project.plan ? resourcesInPlan.value : props.catalog)
const reuseCount=computed(()=>resourcesInPlan.value.filter(r=>r.available).length)
const planItems=computed(()=>planObjects(pool.value,resourcesInPlan.value,planAssistant.value))
const sampleMessage=computed(()=>planSample(updatedSample(project.plan,pool.value,planAssistant.value),resourcesInPlan.value))
function planChanged(to,from){
  updateSelections(debug.forms,pool.value,project.plan.assistantId,from,to)
  if(!planItems.value.includes(target.value)) {
    active.value=project.plan.assistantId
    if(!tabs.value.includes(active.value)) tabs.value.push(active.value)
  }
  toast('已更新关联 · '+to.name)
}
const planHint=computed(()=>{
  if(!project.plan) return ''
  const flow=planItems.value.find(o=>o.kind==='flow' && o.inputKey==='amount')
  if(flow && Number(flow.limit)===5000) return '把'+flow.name+'的阈值改为 8000'
  return '新建技能「补充信息核对」'
})
const body=ref(),settings=reactive(defaultSettings())
const preview=ref()
function testEntry(mount){
  const o=target.value
  if(current(o))return run()
  preview.value={name:o.name,label:o.text,place:mount[0],object:mount[1],key:o.key,
    error:issue(o)||(o.key!==mount[2]?'当前入口要求字段 '+mount[2]:'')}
  pop('preview')
}
const {width,narrow,mobile,agent,collapsed,show,cssSizes,setLayout,restore,revealEditor,revealChat,toggleChat,toggleFiles,toggleList,resize}
  = useStudioLayout(project,settings,body, () => thread.value?.testAssistantId && !thread.value.editing ? .47 : undefined)
const layoutBox=ref(),menu=ref(false)
const target=computed(()=>source(active.value))
const byKind=k=>pool.value.filter(o=>o.kind===k)
const dirty=o=>hash(o)!==hash(lookup(saved.value,o.id))
const changes=computed(()=>pool.value.filter(dirty))
const toastText=ref(''),dialog=ref(),modal=ref(''),draftTitle=ref(''),selectedThread=ref(),messages=ref(),editorTabs=ref(),input=ref()
const createType=ref('skill'),pluginType=ref('工作台'),name=ref(''),libraryFilter=ref('')
const check = process ? issue : objectIssue
const inputObject = computed(() => target.value || pool.value[0])
const runner = useProjectDebug(session, graph, target, process, props.projectResources)
const { successful } = runner
const chat = useConversationDebug(session, thread, target, graph, props.projectResources,
  { agent, setLayout, revealEditor, revealChat, close, bottom })
const { active:talking, assistants, assistant:testAssistant, report:round, trace, stale, examples:prompts } = chat
// 中等宽度收起会话列表，保留消息与调用过程的并排对照。
const paired = computed(() => narrow.value && width.value >= 680 &&
  (talking.value || (showPlan.value && agent.value && !debug.visible)))
const pairedVisible = computed(() => paired.value && (show.value.chat || show.value.editor))
const rightVisible = computed(() => show.value.editor || pairedVisible.value)
function launchChat(){
  if(talking.value) return chat.leave(true)
  if(!assistants.value.length) return add('assistant')
  chat.start()
}
function trySample() {
  const id = planAssistant.value?.id
  if (!id || !sampleMessage.value) return
  if (!talking.value || testAssistant.value.id !== id) chat.start(id)
  const draft = thread.value.input
  chat.send(sampleMessage.value)
  thread.value.input = draft
}
function showProjectPlan() {
  project.showPlan = true
  chat.edit()
  nextTick(() => { if (editorTabs.value) editorTabs.value.scrollLeft = 0 })
}
function closeTrace(){
  if(narrow.value&&!paired.value) revealChat()
  else chat.edit()
}
const focusSection = ref('')
const selectedEntry = computed(() => source(debug.entry || inferEntry(target.value,pool.value)) || inputObject.value)
const joinable = o => process && (o.kind!=='plugin'||o.type==='工作台')
const missingAbility = o => abilityKinds.includes(o.kind) && !graph.value.assistant[o.kind+'Ids'].includes(o.id)
const current = o => process && links[o.kind]===o.id
const hasChanges = computed(() => changes.value.length || hash(savedLinks.value)!==hash(links))
const unopened = computed(() => (process ? starter : samples).filter(r =>
  !pool.value.some(o => o.id === r.id || o.name === r.name) && (!libraryFilter.value || r.kind === libraryFilter.value)))
const association = ref(null)
const duplicate = computed(() => pool.value.some(o => o.name.toLowerCase() === name.value.trim().toLowerCase()))
const parent = computed(() => {
  const owner = source(session.parents[active.value])
  if (!owner || !target.value) return
  const key = target.value.kind+'Id'
  return owner[key+'s']?.includes(active.value) || owner[key]===active.value ? owner : undefined
})
function saveAndReturn() {
  const owner = parent.value
  if (!owner || !save()) return
  delete session.parents[active.value]
  open(owner.id)
}
const objectHints = {
  assistant:'补充：缺少关键信息时，先向用户提问。', skill:'补充：执行前先核对必填项。',
  flow:'把判断阈值改为 20', tool:'把输出字段改为 resultValue', plugin:'把操作名称改为「打开详情」',
}
let timeout
function toast(text){toastText.value=text;clearTimeout(timeout);timeout=setTimeout(()=>toastText.value='',2300)}
function pop(key){menu.value=false;modal.value=key;nextTick(()=>{if(!dialog.value.open)dialog.value.showModal();dialog.value.querySelector('[autofocus]')?.focus()})}
function close(){modal.value='';dialog.value?.close()}
async function locate(step) {
  open(step.id)
  await nextTick()
  if (active.value === step.id) focusSection.value = step.section || ''
}
function open(id,editor=true){
  focusSection.value = ''
  if(!source(id))return
  project.showPlan=false
  if(!tabs.value.includes(id))tabs.value.push(id)
  active.value=id
  fold[source(id).kind]=false
  if(editor)chat.edit()
  nextTick(()=>editorTabs.value?.querySelector('.selected')?.scrollIntoView({block:'nearest',inline:'nearest'}))
}
function closeTab(id){
  const i=tabs.value.indexOf(id)
  if(i<0)return
  tabs.value.splice(i,1)
  if(active.value===id)active.value=tabs.value[Math.min(i,tabs.value.length-1)]||''
  if(!active.value && project.plan)project.showPlan=true
}
function layout(l){
  if(l==='editor') chat.leave()
  setLayout(l);menu.value=false
  nextTick(()=>{editorTabs.value?.querySelector('.selected')?.scrollIntoView({block:'nearest',inline:'nearest'});bottom()})
}
function side(){if(agent.value)toggleList();else toggleFiles()}
function dock(){const hide=show.value.editor&&!trace.value&&project.dock;chat.edit();project.dock=hide?'':'未保存'}
function save(all=false){
  if(!all && !target.value){ toast('请先打开要保存的对象'); return false }
  // 只顺带保存尚无原件的依赖，保留其他对象上正在编辑的草稿。
  const list = all ? pool.value.filter(o=>planItems.value.includes(o) || !check(o)) : dependencies(target.value,pool.value)
    .filter(o => o === target.value || !lookup(saved.value,o.id))
  const bad = list.find(o=>check(o))
  if(bad){toast(bad.name+' · '+check(bad));open(bad.id);return false}
  for(const r of list){
    const old=lookup(saved.value,r.id)
    if(old)Object.assign(old,clone(r));else saved.value.push(clone(r))
    if(current(r))savedLinks.value[r.kind]=r.id
  }
  toast(all ? list.length===pool.value.length?'项目已保存':'方案已保存，未完成的被替换对象仍保留为草稿' : '已保存 · '+target.value.name)
  return true
}
function add(kind = process ? 'skill' : 'assistant', binding = null, suggested = ''){
  createType.value=kind
  association.value=binding
  name.value=suggested
  pluginType.value='工作台'
  pop('create')
}
function createReference(kind, field) {
  add(kind, { owner:target.value, field })
}
function library(k=''){libraryFilter.value=k;association.value=null;pop('library')}
function addItem(item){
  pool.value.push(clone(item))
  const binding = association.value
  if (binding) {
    if (binding.owner.kind === 'assistant') binding.owner[item.kind+'Ids'].push(item.id)
    else {
      binding.owner[binding.field] = item.id
      if(binding.field==='toolId') binding.owner.libraryToolId=''
    }
    session.parents[item.id] = binding.owner.id
    association.value = null
  }
  close();search.value='';project.dock='';open(item.id)
}
function make(){
  if(!name.value.trim() || duplicate.value)return
  let id
  do { id = 'custom' + (++session.sequence) } while (source(id))
  addItem((process ? create : blankObject)(createType.value,id,name.value.trim(),pluginType.value))
}
function link() {
  const { kind, id } = target.value
  links[kind]=id
  if (abilityKinds.includes(kind)) {
    const ids = graph.value.assistant[kind+'Ids']
    if (!ids.includes(id)) ids.push(id)
  }
  close()
  toast('已更换送审样例中的对象，原有引用保留。')
}
function showChat() {
  debug.visible = false
  revealChat()
  bottom()
}
function showDebug(mode = debug.mode) {
  close()
  chat.leave()
  runner.selectMode(mode)
  revealChat()
}
function unitDebug() {
  if (!target.value) return
  showDebug('unit')
  runner.start()
}
function run() {
  if (!inputObject.value) { add(); return }
  if (!target.value) open(inputObject.value.id)
  showDebug('joint')
  return runner.start()
}
function restoreDebug(report) {
  if (report.isUnit) open(report.rootId,false)
  runner.restoreReport(report)
  revealChat()
}
function runForVersion() {
  if (pool.value.length!==1) return run()
  if (!target.value) open(pool.value[0].id)
  unitDebug()
}
function snapshot(){
  if(!successful.value || !save(true))return
  versions.value.unshift({record:versions.value.length+1,items:clone(saved.value),refs:clone(savedLinks.value)})
  toast('已保存项目快照')
}
function bottom(){nextTick(()=>{if(messages.value)messages.value.scrollTop=messages.value.scrollHeight})}
function switchChat(i){
  if(i!==undefined && project.threads[i]?.testAssistantId) return chat.show(i)
  if(i===undefined && talking.value) return chat.start(testAssistant.value.id,true)
  if(i===undefined){
    project.threads.unshift(buildThread('',active.value,[]))
    i=0
  }
  project.currentThread=i;thread.value.unread=false
  if(thread.value.messages[0]?.scenario && thread.value.messages.length === 1)project.showPlan=true
  else if(thread.value.target)open(thread.value.target,false)
  close();showChat()
}
function handle(command,i){
  const r=project.threads[i]
  if(command==='rename'||command==='delete'||command==='read'){
    selectedThread.value=r;draftTitle.value=threadName(r);pop(command)
  }else if(command==='pin')r.pinned=!r.pinned
  else if(command==='unread')r.unread=!r.unread
  else if(command==='restore')r.archivedAt=undefined
  else if(command==='archive'){
    r.archivedAt=Date.now()
    if(r===thread.value)nextThread()
  }
}
function nextThread(){
  const next=project.threads.findIndex(o=>!o.archivedAt)
  switchChat(next<0?undefined:next)
}
function remove(){
  const before=thread.value
  project.threads.splice(project.threads.indexOf(selectedThread.value),1)
  if(before===selectedThread.value)nextThread()
  else project.currentThread=project.threads.indexOf(before)
  close()
}
function ask(text){
  chat.leave()
  showChat()
  thread.value.input=text
  nextTick(()=>input.value?.focus())
}
function send(){
  const t=thread.value,request=t.input.trim()
  if(!request)return
  const creation = request.match(/^(?:请|帮我|请帮我)?(?:新建|创建)\s*(?:一个|一项)?\s*(助理|技能|工具|工作流|(?:dsh\s*)?插件|工作台|会话扩展|资源扩展|连接器)\s*(?:叫做?|名为)?(.*)$/i)
  if(!process && mode.value==='Agent' && creation) {
    const kind = order.find(k => types[k] === creation[1]) || 'plugin'
    const title = creation[2].replace(/^[「『“\s：:]+|[」』”。，\s]+$/g,'')
    t.input=''
    const owner=showPlan.value && abilityKinds.includes(kind) ? planAssistant.value : null
    add(kind,owner ? {owner} : null,title.slice(0,32))
    if (Object.hasOwn(mounts,creation[1])) pluginType.value=creation[1]
    return
  }
  let o=target.value
  if(project.plan) {
    if(mode.value==='Agent' && /^(?:请|帮我)?(?:用示例|开始|再|进行)?(?:联调|试跑)(?:示例|一次)?[。！!]?$/.test(request)){
      t.input=''
      return trySample()
    }
    // 点名的对象优先。方案内有多条工作流时，先明确要改哪一条。
    const named=(showPlan.value ? planItems.value : pool.value).filter(item=>item.name && request.includes(item.name))
    if(named.length===1) o=named[0]
    else if(showPlan.value) {
      const flows=planItems.value.filter(o=>o.kind==='flow')
      o=planAssistant.value
      if(/阈值|超过|大于|小于|金额|优先级/.test(request) && flows.length){
        const matching=flows.filter(flow=>/优先级/.test(request) && flow.inputKey==='priority' ||
          /金额/.test(request) && flow.inputKey==='amount')
        if(flows.length>1 && matching.length!==1) {
          t.messages.push({request,answer:'请指定要修改的工作流，或先在项目方案中打开它。',scenario:true})
          t.input='';t.updated=Date.now();bottom()
          return
        }
        o=matching[0] || flows[0]
      }
    }
  }
  if(!o){ pool.value.length ? pop('objects') : add(); return }
  t.input='';t.updated=Date.now();t.target=o.id
  const pending=mode.value==='Agent'?fromText(o,request,check):null
  if(pending && !process && o.kind==='flow') pending.label='判断阈值'
  const m={target:o.id,request,answer:''}
  if(pending){
    m.answer='建议只改「'+o.name+'」的'+pending.label+'。确认后写入当前项目草稿。'
    m.proposal={...pending,status:'pending'}
  }else if(/试跑|运行|联调|测试/.test(request)&&mode.value==='Agent'){
    const report = run()
    m.answer = report.pass ? '本地联调通过，可以在调试栏查看每一步的输入和输出。' :
      '联调未通过。' + report.cases.find(c=>!c.pass).reason + ' 可从调试栏定位配置。'
  }else if(!process){
    m.answer = describe(o,pool.value)
    if(mode.value==='Agent') m.hint=objectHints[o.kind]
  }else{
    const intro={
      assistant:validate({...graph.value,assistant:o}).map(e=>e.text).join('。')||'助理已添加技能和工作流，并开启校核工具。',
      tool:'校核工具返回 '+(o.key||'未填写')+'。送审流程读取 deviationMm。'+(o.key==='deviationMm'?'字段匹配。':'需要对齐字段。'),
      flow:issue(o)||'当前以 '+display('limit',o.limit)+' 为界。工艺卡 A 偏差 0.28 mm，'+(.28>o.limit?'大于阈值，应转人工复核。':'没有超过阈值，进入审批。'),
      plugin:o.type+'用 '+(o.key||'未填写')+' 传入业务对象，点击入口预览按钮可测试。',
      skill:/缺少实测值|缺值/.test(o.text)?'技能中写明了缺值处理。可用工艺卡 D 验证退回补录分支。':'当前正文未匹配到“缺少实测值”或“缺值”，请核对补录规则。'
    }
    m.answer=intro[o.kind]+(mode.value==='Agent'?' 可以直接在配置页修改，或试试下面的指令。':'')
    if(mode.value==='Agent')m.hint=promptExamples[o.kind]
  }
  t.messages.push(m);bottom()
}
function apply(m){
  const p=m.proposal,r=source(p.target)
  if(p.status!=='pending'||hash(r)!==p.basis)return
  r[p.key]=p.next;p.status='accepted';open(r.id)
}
function shortcut(e){
  if(e.key==='Escape')menu.value=false
  if(modal.value||e.target?.closest?.('dialog[open],[role=dialog]')||!(e.metaKey||e.ctrlKey)||e.altKey||e.isComposing)return
  switch(e.key.toLowerCase()){
    case 'e':e.preventDefault();layout(agent.value?'editor':'agent');break
    case 's':e.preventDefault();document.activeElement?.blur();save(e.shiftKey||showPlan.value);break
    case 'b':e.preventDefault();side();break
  }
}
function format(key, value){return !process && key==='limit' ? String(value ?? '未设定') : display(key,value)}
function away(e){if(!layoutBox.value?.contains(e.target))menu.value=false}
onMounted(()=>{
  document.addEventListener('keydown',shortcut)
  document.addEventListener('pointerdown',away)
  editorTabs.value?.querySelector('.selected')?.scrollIntoView({block:'nearest',inline:'nearest'})
  bottom()
  const intent = session.homeIntent
  if (!intent) return
  delete session.homeIntent
  if (intent.action === 'chat') {
    if (thread.value.testAssistantId === intent.objectId && intent.objectId) chat.show(project.currentThread)
    else chat.start(intent.objectId)
  } else if (intent.action === 'manual') {
    showDebug()
  } else if (intent.action === 'edit') {
    layout('editor')
    debug.visible = false
    if (intent.objectId || inputObject.value) open(intent.objectId || inputObject.value.id)
    else revealEditor()
  } else if (intent.action === 'agent') {
    chat.leave()
    layout('agent')
    showChat()
  }
})
onUnmounted(()=>{clearTimeout(timeout);document.removeEventListener('keydown',shortcut);document.removeEventListener('pointerdown',away)})
const titles={preview:'插件入口试运行',create:'新建开发对象',library:'从样例中选用',versions:'版本管理',rename:'重命名会话',delete:'删除会话',read:'已归档会话',history:'项目会话',objects:'打开项目对象',home:'开发项目',join:'更换联调对象',work:'工作台',settings:'项目配置'}
defineExpose({pop, library})
</script>
<template>
<div class="project-demo">
  <section class="development-page" :class="{'agent-layout':agent}" :data-mobile="mobile">
    <header class="project-bar">
      <button class="icon-button" title="项目首页" aria-label="返回项目首页" @click="workspace ? emit('home') : pop('home')"><House :size="16"/></button>
      <ChevronRight class="path-chevron" :size="15"/>
      <button class="project-name" @click="pop('objects')" title="打开项目对象"><span>{{project.name}}</span><ChevronDown :size="14"/></button>
      <div class="bar-actions">
        <div class="project-actions">
          <button v-if="assistants.length" class="theme-primary talk-launch" :class="{ active:talking }"
            :aria-label="talking?'退出对话联调':'对话联调'" :title="talking?'返回开发会话':'在 Agent 布局中与项目助理对话'" @click="launchChat">
            <component :is="talking?X:MessageSquare" :size="14"/>{{ talking?'退出联调':'对话联调' }}
          </button>
          <div class="run-group" :class="{ secondary:assistants.length }">
            <button class="theme-primary launch" :disabled="!pool.length" aria-label="项目联调" title="手动联调 · 设置输入或运行测试用例" @click="run"><Play :size="13" fill="currentColor"/><span><span class="run-label">{{assistants.length?'手动':'项目'}}</span>联调</span></button>
            <button class="theme-primary run-options" aria-label="联调配置" title="联调配置" @click="pop('settings')"><ChevronDown :size="14"/></button>
          </div>
          <button class="version-action" aria-label="版本管理" title="版本管理" @click="pop('versions')"><Tags :size="15"/><span>版本管理</span></button>
        </div>
        <span class="separator"></span>
        <div class="layout-box" ref="layoutBox">
          <button class="layout-trigger" aria-label="切换窗口布局" title="切换窗口布局 · Ctrl / ⌘ E" :aria-expanded="menu" @click="menu=!menu">{{agent?'Agent':'Editor'}}<ChevronDown :size="13"/></button>
          <div v-if="menu" class="layout-popover">
            <header>窗口布局<small>⌘ / Ctrl E</small></header>
            <StudioLayouts :model-value="project.layout" @update:model-value="layout"/>
            <div class="panel-menu" @click="menu=false">
              <template v-if="!narrow">
                <button v-if="agent" @click="toggleList"><List/>会话侧栏<Check v-if="show.list"/></button>
                <button @click="toggleFiles"><Files/>项目对象<Check v-if="show.files"/></button>
                <button v-if="!agent" @click="toggleChat"><MessageSquare/>会话与调试<Check v-if="show.chat"/></button>
                <button @click="dock"><PanelBottom/>未保存的修改<Check v-if="project.dock"/></button>
              </template>
              <button @click="restore();project.dock=''"><RotateCcw/>恢复默认布局</button>
            </div>
          </div>
        </div>
        <div class="toggle-panels" v-if="!narrow">
          <button class="icon-button" title="未保存的修改" aria-label="查看未保存的修改" :aria-pressed="!!project.dock" @click="dock"><PanelBottom :size="16"/></button>
          <button class="icon-button" :title="agent?'切换项目对象':'切换 AI 会话'" :aria-label="agent?'切换项目对象':'切换 AI 会话'" :aria-pressed="agent?show.files:show.chat" @click="agent?toggleFiles():toggleChat()"><component :is="agent?Files:MessageSquare" :size="16"/></button>
        </div>
        <button class="icon-button settings" aria-label="项目配置" title="项目配置" @click="pop('settings')"><Settings :size="16"/></button>
      </div>
    </header>
    <nav v-if="narrow" class="mobile-nav" aria-label="开发视图">
      <button v-if="agent" :aria-pressed="show.list" @click="toggleList"><List :size="14"/>会话</button>
      <button :aria-pressed="show.files" @click="mobile='files'"><Files :size="14"/>对象</button>
      <button :aria-pressed="rightVisible&&!trace" @click="chat.edit"><SquarePen :size="14"/>{{ showPlan&&!talking ? (paired?'对话与方案':'方案') : '编辑器' }}</button>
      <button v-if="!paired" :aria-pressed="show.chat&&!debug.visible" @click="showChat"><MessageSquare :size="14"/>对话</button>
      <button v-if="talking" :aria-pressed="rightVisible&&trace" @click="chat.view()"><GitBranch :size="14"/>{{ paired?'对话与调用过程':'过程' }}</button>
      <button v-else :aria-pressed="show.chat&&debug.visible" @click="showDebug()"><FlaskConical :size="14"/>调试</button>
    </nav>
    <div ref="body" class="studio-body" :class="{paired:pairedVisible}" :style="cssSizes">
      <button v-if="!narrow" class="shell-sidebar-toggle" :aria-label="collapsed?'展开侧栏':'收起侧栏'" :aria-expanded="!collapsed" @click="side">
        <component :is="collapsed?ChevronRight:ChevronLeft" :size="13"/>
      </button>
      <nav v-if="collapsed" class="studio-rail">
        <button class="icon-button" aria-label="展开侧栏导航" @click="side"><PanelLeft/></button>
        <button class="icon-button" :aria-label="agent?'新建会话':'新建对象'" @click="agent?switchChat():add()"><Plus/></button>
        <button class="icon-button" :aria-label="agent?'查看会话':'查看对象'" @click="pop(agent?'history':'objects')"><component :is="agent?MessageSquare:Files"/></button>
      </nav>
      <aside v-show="show.files" class="explorer" aria-label="项目对象">
        <header class="studio-strip">
          <strong>项目对象</strong><div class="grow"></div>
          <button class="icon-button" aria-label="搜索项目对象" title="搜索项目对象" @click="finding=!finding;search=''"><Search :size="15"/></button>
          <button class="icon-button" aria-label="新建对象" title="新建对象" @click="add()"><Plus :size="17"/></button>
        </header>
        <label class="filter" v-if="finding"><Search :size="14"/><input type="search" v-model="search" placeholder="搜索对象" aria-label="搜索名称"></label>
        <div class="tree">
          <template v-for="k in order" :key="k">
            <div v-if="!search.trim()||byKind(k).some(o=>(o.name+types[k]).includes(search.trim()))" class="folder">
              <button class="folder-name" :aria-expanded="!fold[k]" @click="fold[k]=!fold[k]"><component :is="fold[k]?ChevronRight:ChevronDown" :size="14"/>{{types[k]}} <small>{{byKind(k).length}}</small></button>
              <button class="icon-button tree-add" :aria-label="'新建'+types[k]" @click="add(k)"><Plus :size="14"/></button>
            </div>
            <template v-if="!fold[k]">
              <button v-for="r in byKind(k).filter(o=>(o.name+types[k]).includes(search.trim()))" :key="r.id" :aria-label="current(r)?'打开'+types[k]:'打开'+r.name" :class="['leaf',k,{chosen:r.id===active}]" :title="r.name" @click="open(r.id)">
                <component :is="icons[k]" :size="16"/><span>{{r.name}}</span><i v-if="dirty(r)" class="dirty"></i>
              </button>
            </template>
          </template>
          <p v-if="search.trim()&&!pool.some(o=>(o.name+types[o.kind]).includes(search.trim()))" class="quiet">没有匹配的对象</p>
          <button class="import" @click="library()"><LibraryBig :size="15"/>从样例中选用</button>
        </div>
        <div class="tree-foot">
          <button @click="pop('settings')"><Network :size="15"/>联调配置<ChevronRight :size="14"/></button>
        </div>
      </aside>
      <StudioDivider v-if="!narrow&&show.files" label="调整项目对象宽度" @resize="resize('files',$event)"/>
      <div v-if="trace&&rightVisible" class="trace-viewport">
        <ConversationTrace :report="round" :prior="round?.retryOf ? thread.messages[round.retryOf-1] : undefined"
          :assistant-name="testAssistant.name" :stale="stale" @select="round.selectedRoute=$event" @view="chat.view"
          @locate="locate" @retry="chat.retry()" @close="closeTrace"/>
      </div>
      <main v-show="rightVisible&&!trace" class="stage">
        <div v-if="talking&&!trace" class="resume-test">
          <button class="back-test" @click="chat.view()"><ChevronLeft :size="14"/>调用过程</button>
          <span v-if="round">#{{ round.number }} · {{ stale?'草稿已修改':round.request }}</span>
          <button v-if="round" class="retry-test" aria-label="用草稿重试" :title="'重新发送「'+round.request+'」'" @click="chat.retry()">
            <RotateCcw :size="13"/>用草稿重试
          </button>
        </div>
        <div class="file-header">
          <div ref="editorTabs" class="file-tabs" aria-label="编辑器标签" @wheel.prevent="editorTabs.scrollLeft+=$event.deltaY||$event.deltaX">
            <div v-if="project.plan" class="plan-tab" :class="{selected:showPlan}">
              <button @click="showProjectPlan" :aria-pressed="showPlan"><Network :size="14"/>项目方案</button>
            </div>
            <div v-for="id in tabs" :key="id" :class="[source(id).kind,{selected:id===active&&!showPlan}]">
              <button @click="open(id)" :aria-pressed="id===active&&!showPlan" :title="source(id).name"><component :is="icons[source(id).kind]" :size="14"/>{{source(id).name}}</button>
              <button class="close-tab" :aria-label="'关闭'+source(id).name" title="关闭并保留草稿" @click="closeTab(id)">
                <i class="dirty" v-if="dirty(source(id))"></i><X :size="13" v-else/>
              </button>
            </div>
          </div>
          <button class="icon-button" aria-label="所有对象" title="所有对象" @click="pop('objects')"><ChevronDown :size="16"/></button>
          <button class="icon-button save-action" :aria-label="showPlan?'全部保存':'保存当前对象'" :title="(showPlan?'全部保存':'保存当前对象')+' · Ctrl / ⌘ S'" :disabled="!target&&!showPlan" @click="save(showPlan)"><Save :size="15"/><span v-if="!narrow">{{showPlan?'全部保存':'保存'}}</span></button>
        </div>
        <ProjectPlan v-if="showPlan" :plan="project.plan" :row="planRow" :pool="pool"
          :resources="resourcesInPlan" :catalog="catalog" :sample="sampleMessage" @locate="locate" @changed="planChanged"
          :show-test="!(show.chat||pairedVisible) || !thread.messages[0]?.scenario || debug.visible" @open="open" @test="trySample"/>
        <div class="source-area" v-else-if="target">
          <div class="crumb">
            <button @click="pop('objects')">{{types[target.kind]}}</button><ChevronRight :size="13"/><span>{{target.name}}</span><div class="grow"></div>
            <button v-if="parent" class="return-owner" :title="'保存后返回'+parent.name" @click="saveAndReturn"><Check :size="13"/>保存并返回{{types[parent.kind]}}</button>
            <span v-if="process&&!current(target)" class="standalone">未用于送审样例</span>
            <button v-if="!current(target)&&joinable(target)" @click="pop('join')"><Network :size="14"/>用于联调</button>
            <button aria-label="单独调试" title="单独调试当前对象" @click="unitDebug"><FlaskConical :size="14"/><span>单独调试</span></button>
            <button @click="ask('请检查「'+target.name+'」的配置。')"><Sparkles :size="13"/>问 AI</button>
          </div>
          <component v-if="target.kind==='assistant'||target.kind==='flow'"
            :is="target.kind==='assistant'?assistantEditor:WorkflowEditor" :key="active"
            :item="target" :pool="pool" :graph="graph" :process="process" :focus-section="focusSection" :library-tools="target.kind==='flow'?toolReferences:undefined"
            @open="open" @create="createReference" @ask="ask" @debug="unitDebug"/>
          <ObjectEditor v-else :key="active" :item="target" :pool="pool" :graph="process ? graph : undefined" :library-tools="toolReferences"
            @open="open" @create="createReference" @ask="ask" @run="testEntry"/>
        </div>
        <div v-else-if="!pool.length" class="start-empty">
          <div class="start-choices">
            <h2>创建第一个开发对象</h2>
            <p>选择一种类型打开配置页，之后可以随时添加其他对象。</p>
            <button v-for="k in order" :key="k" class="start-choice" :class="k" @click="add(k)">
              <span><component :is="icons[k]" :size="20"/></span>
              <div><strong>{{types[k]}}</strong><small>{{descriptions[k]}}</small></div><Plus :size="16"/>
            </button>
            <button class="link" @click="library()"><LibraryBig :size="15"/>从样例中选用</button>
          </div>
        </div>
        <div v-else class="studio-empty"><Files :size="38"/><button @click="pop('objects')">打开项目对象</button><button @click="add()">新建对象</button></div>
        <StudioDivider v-if="project.dock" horizontal label="调整底部面板高度" @resize="resize('dock',$event)"/>
        <div v-if="project.dock" class="testPanel">
          <div class="dockHead">
            <strong>未保存的修改 · {{changes.length}}</strong>
            <div class="grow"></div>
            <button class="icon-button" aria-label="关闭底部面板" @click="project.dock=''"><X :size="15"/></button>
          </div>
          <div class="dockContent">
              <button class="changeRow" v-for="o in changes" :key="o.id" @click="open(o.id)"><component :is="icons[o.kind]" :size="15"/>{{o.name}}</button>
              <div class="emptyState">{{hasChanges?'当前项目有未保存的修改':'项目已保存'}}<button v-if="hasChanges" @click="save(true)">全部保存</button></div>
          </div>
        </div>
      </main>
      <StudioDivider v-if="!narrow&&show.chat" label="调整 AI 会话宽度" @resize="resize('chat',$event)"/>
      <aside class="agent" v-show="show.chat||pairedVisible" :aria-label="talking?'联调会话':debug.visible?'调试侧栏':'AI 开发助手'">
        <ConversationChat v-if="talking" :key="thread.id" :thread="thread" :assistant="testAssistant" :assistants="assistants"
          :examples="prompts" :trace-open="trace&&rightVisible" @select="chat.start" @new="chat.start(testAssistant.id,true)"
          @send="chat.send" @retry="chat.retry" @view="chat.view" @configure="open(testAssistant.id)"/>
        <template v-else>
        <header v-if="!narrow||!debug.visible" class="studio-strip">
          <strong v-if="narrow">{{agent?threadName(thread):'AI 会话'}}</strong>
          <button v-else class="side-tab" :aria-pressed="!debug.visible" @click="showChat"><MessageSquare :size="14"/>AI 会话</button>
          <button v-if="!narrow" class="side-tab" :aria-pressed="debug.visible" @click="showDebug()"><FlaskConical :size="14"/>调试</button>
          <strong v-if="agent&&!debug.visible&&!narrow">{{threadName(thread)}}</strong>
          <div class="grow"></div>
          <button v-if="!debug.visible" class="icon-button" aria-label="创建项目会话" title="新建会话" @click="switchChat()"><Plus :size="16"/></button>
          <button v-if="!debug.visible" class="icon-button" aria-label="会话历史" title="会话历史" @click="pop('history')"><History :size="16"/></button>
          <button v-if="!agent&&!narrow" class="icon-button" title="收起侧栏" :aria-label="debug.visible?'关闭调试':'关闭 AI 对话'" @click="toggleChat"><X :size="16"/></button>
        </header>
        <DebugPanel v-if="debug.visible" :runner="runner" :debug="debug" :pool="pool" :icons="icons" :process="process"
          @open="locate" @view="pool.length ? pop('objects') : add()" @setup="pop('settings')" @restore="restoreDebug" @mode="showDebug"/>
        <template v-else>
        <div ref="messages" class="log" role="log">
          <div v-if="!thread.messages.length" class="greeting">
            <Sparkles :size="25"/><h2>{{target?'一起检查配置':'今天想开发什么？'}}</h2>
            <template v-if="target">
              <button @click="ask('请检查「'+target.name+'」的配置。')">检查当前配置 <ArrowRight :size="15"/></button>
              <button @click="ask((process?promptExamples:objectHints)[target.kind])">试试修改建议 <ArrowRight :size="15"/></button>
            </template>
            <template v-else-if="!pool.length">
              <p>输入对象类型和名称，确认后开始配置。</p>
              <button @click="ask('新建助理「设备巡检」')">新建助理「设备巡检」 <ArrowRight :size="15"/></button>
              <button @click="ask('创建工作流「异常分派」')">创建工作流「异常分派」 <ArrowRight :size="15"/></button>
            </template>
            <button v-else @click="pop('objects')">打开项目对象 <ArrowRight :size="15"/></button>
          </div>
          <div v-for="(m,i) in thread.messages" :key="thread.id+i" class="turn">
            <div class="question">{{m.request}}</div>
            <div v-if="m.scenario && project.plan?.adjusted && m.request===project.plan.request" class="reply">
              <details><summary>查看 Agent 初始方案</summary>{{m.answer}}</details>
              已按你的调整更新关联关系和联调示例。
            </div>
            <div v-else class="reply">{{m.answer}}</div>
            <div v-if="m.scenario" class="scenario-reply">
              <button class="plan-link" @click="showProjectPlan" aria-label="查看项目方案">
                <Network :size="16"/>查看项目方案<span>复用 {{reuseCount}} · 待开发 {{planItems.length}}</span><ArrowUpRight :size="14"/>
              </button>
              <template v-if="m.target && sampleMessage">
                <p>用下面的示例联调，查看助理调用了哪些对象。</p>
                <div class="sample-message">
                  <span>{{sampleMessage}}</span>
                  <button class="demo-primary" @click="trySample"><Play :size="13"/>用示例联调</button>
                </div>
                <button v-if="showPlan && thread.messages.length===1 && mode==='Agent'" class="hint-prompt plan-hint" @click="ask(planHint)">{{planHint}}<ArrowUpRight :size="13"/></button>
              </template>
            </div>
            <button v-else-if="!m.proposal" class="target-link" @click="open(m.target)"><component :is="icons[source(m.target).kind]" :size="14"/>{{source(m.target).name}} <ArrowUpRight :size="13"/></button>
            <button v-if="m.hint" class="hint-prompt" @click="ask(m.hint)">{{m.hint}}</button>
            <div v-if="m.proposal" class="suggestion">
              <button class="target-link" @click="open(m.target)"><component :is="icons[source(m.target).kind]" :size="15"/>{{source(m.target).name}}<ArrowUpRight :size="13"/></button>
              <div class="compare"><small>{{m.proposal.label}}</small>
                <del>{{format(m.proposal.key,m.proposal.old)}}</del><ArrowRight :size="14"/><ins>{{format(m.proposal.key,m.proposal.next)}}</ins>
              </div>
              <div v-if="m.proposal.status==='accepted'" class="actions"><span class="good"><CircleCheck :size="14"/>已应用</span><button class="link" @click="project.plan?trySample():run()">项目联调 <ArrowRight :size="14"/></button></div>
              <small v-else-if="m.proposal.status==='dismissed'">已忽略</small>
              <div v-else-if="hash(source(m.target))!==m.proposal.basis" class="actions"><small>对象已修改，原建议已失效</small><button @click="open(m.target)" class="link">查看配置</button></div>
              <div class="actions" v-else><button class="demo-primary" @click="apply(m)">应用修改</button><button class="link grey" @click="m.proposal.status='dismissed'">忽略</button></div>
            </div>
          </div>
        </div>
        <div class="writebox">
          <button v-if="showPlan" class="context-label" title="切换编辑对象" @click="pop('objects')"><Network :size="14"/>项目方案<ChevronDown :size="12"/></button>
          <button v-else-if="target" class="context-label" title="切换编辑对象" @click="pop('objects')"><component :is="icons[target.kind]" :size="14"/>{{target.name}}<ChevronDown :size="12"/></button>
          <textarea ref="input" v-model="thread.input" aria-label="项目对话" :disabled="!showPlan&&!target&&(process||mode==='Ask')" :placeholder="showPlan?'输入对象名称和想调整的内容…':!target?(process||mode==='Ask'?'先打开一个对象':'如「新建技能 巡检规范」'):mode==='Ask'?'询问当前对象的配置…':'描述你想修改的内容…'" @keydown.enter.exact="if(!$event.isComposing){$event.preventDefault();send()}"></textarea>
          <div class="actions">
            <button class="icon-button" aria-label="新建开发对象" title="新建开发对象" @click="add()"><Plus :size="16"/></button>
            <select v-model="mode" aria-label="助手模式"><option>Agent</option><option>Ask</option></select>
            <div class="grow"></div>
            <button class="icon-button send" :disabled="!thread.input.trim()||(!showPlan&&!target&&(process||mode==='Ask'))" aria-label="发送" @click="send"><ArrowUp :size="17"/></button>
          </div>
        </div>
        </template>
        </template>
      </aside>
      <StudioDivider v-if="!narrow&&show.list" label="调整会话侧栏宽度" @resize="resize('list',$event)"/>
      <aside v-if="agent" v-show="show.list" class="threads" aria-label="开发会话列表">
        <StudioThreads :project="project" mode="sidebar" @switch="switchChat" @action="handle"/>
      </aside>
    </div>
    <footer class="studio-status">
      <span><GitBranch :size="13"/>main</span><span><CircleCheck :size="13"/>{{hasChanges?(changes.length?changes.length+' 个对象未保存':'搭配未保存'):'已保存'}}</span>
      <span v-if="showPlan&&!trace">项目方案</span><span v-else-if="target">{{types[target.kind]}} · {{target.name}}</span><div class="grow"></div>
      <span v-if="!narrow">⌘ / Ctrl E　切换布局</span><span class="runtime"><i class="light"></i>个人 dsh · 本地模拟</span>
    </footer>
  </section>
  <dialog ref="dialog" aria-labelledby="dialog-title" @click.self="close" @cancel="close">
    <div class="popup">
      <div class="actions"><h2 id="dialog-title">{{titles[modal]}}</h2><div class="grow"></div><button class="icon-button" aria-label="关闭弹窗" @click="close"><X :size="17"/></button></div>
      <StudioThreads v-if="modal==='history'" :project="project" mode="history" @switch="switchChat" @action="handle"/>
      <form v-if="modal==='rename'" @submit.prevent="selectedThread.title=draftTitle.trim();close()">
        <label>会话名称<input autofocus v-model="draftTitle" maxlength="40"/></label><button class="demo-primary" :disabled="!draftTitle.trim()">保存</button>
      </form>
      <template v-if="modal==='delete'"><p>确认删除「{{threadName(selectedThread)}}」？项目对象和配置保留。</p><button class="demo-primary" @click="remove">确认删除</button></template>
      <template v-if="modal==='read'"><p v-for="m in selectedThread.messages" :key="m.createdAt">{{m.request}}<br>{{m.answer}}</p><button class="demo-primary" @click="selectedThread.archivedAt=undefined;switchChat(project.threads.indexOf(selectedThread))">取消归档并继续</button></template>
      <template v-if="modal==='home'">
        <p>{{project.name}} · {{pool.length}} 个项目对象</p>
        <button class="pick" @click="layout('agent');close()"><MessageSquare :size="17"/><span>Agent 布局<small>继续项目会话，对照配置确认修改</small></span><ChevronRight :size="15"/></button>
        <button class="pick" @click="layout('editor');close()"><SquarePen :size="17"/><span>Editor 布局<small>从对象树打开专属开发配置</small></span><ChevronRight :size="15"/></button>
        <button class="btn" @click="add()"><Plus :size="15"/>新建项目对象</button>
        <button class="btn" @click="pop('work')">预览已保存配置</button>
      </template>
      <template v-if="modal==='work'">
        <p>工作台 · 使用当前项目已保存的配置预览结果</p>
        <div v-for="(c,i) in testSuite(live).cases" class="work-row" :key="i"><b>{{examples[i].title}}</b><span>{{c.d===null?'缺失':c.d.toFixed(2)+' mm'}}</span>{{c.end}}</div>
        <p v-if="validate(live).length">{{validate(live)[0].text}}</p>
        <button class="pick" disabled><Grid2X2 :size="16"/>FDE 工作台<small>预留</small></button>
      </template>
      <template v-if="modal==='settings'&&!process">
        <p>选择联调入口。下方列出关联的项目对象，可在调试栏指定本次调用的能力。</p>
        <template v-if="pool.length">
          <label class="binding"><span>联调入口</span>
            <select aria-label="联调入口配置" :value="selectedEntry.id" @change="debug.entry=$event.target.value">
              <option v-for="r in pool" :key="r.id" :value="r.id">{{r.name}} · {{types[r.kind]}}</option>
            </select>
          </label>
          <div class="run-path">
            <button v-for="o in dependencies(selectedEntry,pool)" :key="o.id" @click="open(o.id);close()">
              <component :is="icons[o.kind]" :size="14"/>{{o.name}} <ArrowUpRight :size="13"/>
            </button>
          </div>
          <button class="demo-primary" @click="showDebug('joint')">设置测试输入</button>
          <button class="btn" @click="run">开始联调</button>
          <button class="btn" @click="save(true)&&close()">全部保存</button>
        </template>
        <button v-else class="demo-primary" @click="add()">新建对象</button>
      </template>
      <template v-else-if="modal==='settings'">
        <p>以下搭配用于四张送审样例。请先在助理中添加对应能力。若要对比多条工作流，请切换到自由联调。</p>
        <label class="binding" v-for="k in order" :key="k">
          <span>{{types[k]}}</span><select v-model="links[k]" :aria-label="'送审样例'+types[k]"><option v-for="o in byKind(k).filter(joinable)" :value="o.id" :key="o.id" :disabled="missingAbility(o)">{{o.name}}{{missingAbility(o)?'（未配置）':''}}</option></select>
          <button class="icon-button" :aria-label="'选用'+types[k]" @click="library(k)"><Plus :size="15"/></button>
        </label>
        <div class="actions"><button class="demo-primary" @click="debug.custom=false;run()">运行送审样例</button><button class="btn" @click="debug.custom=true;showDebug('joint')">自由联调</button><button class="btn" @click="save(true)&&close()">全部保存</button></div>
        <button class="link" @click="pop('work')">预览已保存配置 <ArrowRight :size="14"/></button>
      </template>
      <template v-if="modal==='versions'">
        <p>{{process&&!debug.custom?'四张工艺卡都通过后':pool.length===1?'单独调试或联调通过后':'所选入口联调通过后'}}，可以保存全部对象的配置快照。导出 JSON 后可以在项目首页重新导入。</p>
        <button class="demo-primary" :disabled="!successful" @click="snapshot">保存项目快照</button>
        <button class="btn" @click="runForVersion">重新运行</button>
        <p v-if="!versions.length">还没有项目快照。</p>
        <button class="pick" v-for="v in versions" :key="v.record" @click="downloadProject(session,v)">#{{v.record}}　{{project.name}} · {{v.items.length}} 个对象 <small>导出 JSON</small><Download :size="15"/></button>
      </template>
      <template v-if="modal==='preview'"><p>{{preview.name}} · {{preview.place}} / {{preview.label}}</p>
        <div v-if="preview.error" class="issueRow">{{preview.error}}</div>
        <div v-else class="preview-pass">模拟入口可用 · {{preview.key}} → {{preview.object}}</div>
        <p>仅核对入口与参数，未执行实际业务操作。</p>
      </template>
      <template v-if="modal==='join'"><p>在联调草稿里用「{{target.name}}」替换「{{graph[target.kind].name}}」，两个对象的内容都保留。<template v-if="abilityKinds.includes(target.kind)">新对象将同时添加到当前助理。</template></p><button class="demo-primary" @click="link">确认换用</button></template>
      <template v-if="modal==='objects'||modal==='library'">
        <p v-if="modal==='library'">将样例配置复制到当前项目，后续修改仅影响项目内的对象。</p>
        <button v-for="r in modal==='objects'?pool:unopened" :key="r.id" class="pick" @click="modal==='objects'?(open(r.id),close()):addItem(r)">
          <component :is="icons[r.kind]" :size="17"/><span>{{r.name}}</span><small>{{r.type||types[r.kind]}}</small><ChevronRight :size="14"/>
        </button>
        <p v-if="modal==='library'&&!unopened.length">已选用所有匹配的样例。</p>
        <button class="btn" @click="add(modal==='library'&&libraryFilter||undefined)"><Plus :size="14"/>新建对象</button>
      </template>
      <form v-if="modal==='create'" @submit.prevent="make">
        <div v-if="!association" class="type-options" aria-label="对象类型">
          <button v-for="k in order" :key="k" type="button" :class="k" :aria-pressed="createType===k" @click="createType=k">
            <component :is="icons[k]" :size="18"/>{{types[k]}}
          </button>
        </div>
        <p v-if="association">创建的{{types[createType]}}将关联到「{{association.owner.name}}」。</p>
        <p v-else>{{descriptions[createType]}}</p>
        <label v-if="createType==='plugin'">插件类型<select v-model="pluginType" aria-label="插件类型"><option v-for="t in Object.keys(mounts)" :key="t">{{t}}</option></select></label>
        <label>对象名称<input autofocus v-model="name" aria-label="对象名称" maxlength="32" placeholder="输入名称"/></label>
        <p v-if="duplicate" class="warn" role="alert">项目中已有同名对象，请更换名称。</p>
        <p v-else-if="process">沿用工艺卡送审的样例配置，可在配置页手动加入联调。</p>
        <div class="create-foot"><button type="button" class="btn" @click="close">取消</button>
          <button class="demo-primary" :disabled="!name.trim()||duplicate">创建并打开</button>
        </div>
      </form>
    </div>
  </dialog>
  <div class="project-toast" v-if="toastText" role="status">{{toastText}}</div>
</div>
</template>

<style scoped src="./workspace.css"></style>
