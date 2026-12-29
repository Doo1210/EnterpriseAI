<script setup>
import { ref, computed, nextTick } from 'vue'
import { ArrowRight, ArrowUpRight, Check, CheckCircle2, ChevronDown, ChevronRight, Plus, X, CircleAlert, Play, Search, Trash2, Replace, RotateCcw, ShieldCheck, BriefcaseBusiness, CodeXml, CornerDownRight, FileText, MessageSquareText, GitCompareArrows, FileDown, Network } from 'lucide-vue-next'
import {resourceIcons,extensionMenuIcon} from '@/resourceNavigation'
import PlatformMark from '@/components/PlatformMark.vue'
import FilterTabs from '@/components/FilterTabs.vue'
import ObjectEditor from './ObjectEditor.vue'
import ExtensionTrial from './ExtensionTrial.vue'
import {labels,verbs,seed,types,path,original,object,captions,same,clone,issue,examples,unit,run,abilities,configured,composition} from './scenario.mjs'
const icons={assistant:resourceIcons.助理,skill:resourceIcons.技能,tool:resourceIcons.工具,flow:extensionMenuIcon('workflow'),plugin:resourceIcons.能力扩展}
const navTypes=[{label:'全部',value:''},...types.map(value=>({label:labels[value],value}))]
const rows=ref(clone(seed)), base=ref(clone(seed)), liveLinks=ref({...original}), links=ref({...original})
const mode=ref('home'),role=ref('dev'),active=ref('flow'),single=ref(''), sample=ref(0), recent=ref(['review','guide','board','delta','rules'])
const trial=ref(),modal=ref(''),dialog=ref(),query=ref(''),category=ref(''),name=ref(''),kind=ref('assistant'),pluginType=ref('工作台'),slot=ref(''),victim=ref(null)
const result=ref(null),soloRun=ref(null),pending=ref(null),published=ref(false),feedback=ref('偏差超过 0.20 mm 的工艺卡应转人工复核。'),workTest=ref(null)
const msg=ref(''),notice=ref(''),filters=ref(''),lastMode=ref('home')
let sequence=0,timer
function toast(t){msg.value=t; clearTimeout(timer);timer=setTimeout(()=>msg.value='',3300)}
function go(where){
  mode.value=where; if(['single','scene','home'].includes(where))lastMode.value=where
  nextTick(()=>window.scrollTo(0,0))
}
function pick(array,id){return array.find(r=>r.id===id)}
const row=id=>pick(rows.value,id)
const old=id=>pick(base.value,id)
const bundle=(pool,binding)=>Object.fromEntries(path.map(k=>[k,pick(pool,binding[k])]))
const draft=computed(()=>bundle(rows.value,links.value)),live=computed(()=>bundle(base.value,liveLinks.value))
const profiles=ref(clone(configured)), proposed=ref({...original})
const choiceRows=k=>rows.value.filter(o=>o.kind===k&&compatible(o))
const picks=computed(()=>path.filter(k=>proposed.value[k]!==links.value[k]))
const ready=computed(()=>path.every(k=>row(proposed.value[k])?.kind===k))
function pickAssistant(id){
  proposed.value=composition(rows.value,{...links.value,plugin:proposed.value.plugin},id,profiles.value)
}
function compose(id=links.value.assistant){
  proposed.value={...links.value}
  if(id!==links.value.assistant)pickAssistant(id)
  show('assemble')
}
function remember(){
  const current=links.value
  profiles.value[current.assistant]=Object.fromEntries(abilities.map(k=>[k,current[k]]))
}
function assemble(){
  if(!ready.value)return
  links.value={...proposed.value}
  remember()
  close()
  scenario('assistant',true)
  if(passed.value)focusObject('assistant')
}
const isScene=computed(()=>mode.value==='scene'),shown=computed(()=>isScene.value?draft.value[active.value]:row(single.value))
const current=computed(()=>examples[sample.value])
const signature=computed(()=>JSON.stringify(draft.value)),lastValid=computed(()=>result.value?.stamp===signature.value)
const report=computed(()=>lastValid.value?result.value?.cases:[]),hits=computed(()=>report.value?.filter(r=>r.pass).length||0)
const outcome=computed(()=>report.value?.[sample.value]),passed=computed(()=>hits.value===examples.length)
const before=computed(()=>examples.map(c=>run(live.value,c)))
const impact=computed(()=>report.value.map((c,i)=>({title:examples[i].title,from:before.value[i].end,to:c.end})))
const approved=computed(()=>live.value.flow&&examples.every(c=>run(live.value,c).pass))
const recentList=computed(()=>rows.value.filter(i=>(!category.value||i.kind===category.value)&&
  [i.name,labels[i.kind],i.type].join(' ').toLowerCase().includes(query.value.trim().toLowerCase()))
  .sort((a,b)=>rank(a.id)-rank(b.id)))
function rank(id){const n=recent.value.indexOf(id);return n<0?1000:n}
function mark(id){if(id)recent.value=[id,...recent.value.filter(i=>i!==id)]}
function changed(r){return !same(r,old(r.id))}
function linked(r){return links.value[r.kind]===r.id}
function compatible(r){return r.kind!=='plugin'||r.type==='工作台'}
const newName=computed(()=>name.value.trim())
const nameIssue=computed(()=>newName.value&&rows.value.some(i=>i.name===newName.value&&i.kind===kind.value)?'已有同名对象，请更换名称。':'')
const options=computed(()=>rows.value.filter(o=>o.kind===slot.value&&compatible(o)&&o.name.includes(filters.value.trim())))
const changes=computed(()=>path.filter(k=>!same(live.value[k],draft.value[k])))
function line(k,r){
  if(!r)return '尚未选用'
  return k==='flow'?r.name+(issue(r)?' · 阈值待填写':' · 大于 '+r.limit.toFixed(2)+' mm 转人工复核'):r.name+' · '+(r.key?r.key+' · ':'')+r.text
}
const diff=computed(()=>changes.value.map(k=>({k,from:line(k,live.value[k]),to:line(k,draft.value[k]),sameId:live.value[k]?.id===draft.value[k]?.id})))
const fail=computed(()=>report.value?.findIndex(t=>!t.pass)??-1)
function test(jump=true){
  result.value={stamp:signature.value,cases:examples.map(c=>run(draft.value,c))}
  if(jump&&fail.value>=0&&outcome.value.pass)sample.value=fail.value
}
function focusObject(k){
  active.value=k;mark(links.value[k])
  if(!draft.value[k])openSwap(k)
  if(window.matchMedia('(max-width:820px)').matches)nextTick(()=>{
    const bar=document.querySelector('.editor .pageHeading')
    if(bar&&bar.getBoundingClientRect().top<0)bar.scrollIntoView({block:'start'})
  })
}
function retry(){
  test()
  if(!outcome.value.pass)focusObject(outcome.value.kind)
}
function scenario(k='flow',replay=false,jump=true){
  go('scene')
  if(replay){test(jump);k=outcome.value.kind}
  focusObject(k)
}
function edit(r){single.value=r.id;mark(r.id);soloRun.value=null;go('single')}
function messageFor(r){
  if(!r)return ''
  return r.kind==='flow'?'超过 '+(Number(r.limit)||0).toFixed(2)+' mm 转人工复核':
    r.kind==='tool'?'输出 '+r.key:r.kind==='plugin'?r.type+' · '+r.text:r.text.split('。')[0]
}
function testOne(){
  soloRun.value={id:shown.value.id,stamp:JSON.stringify(shown.value),card:sample.value,...unit(shown.value,current.value)}
}
const soloFresh=computed(()=>soloRun.value?.stamp===JSON.stringify(shown.value)&&soloRun.value.card===sample.value)
function setRole(who){
  role.value=who;close();workTest.value=null
  go(who==='dev'?'home':who==='admin'?'admin':'work')
}
function show(id){
  modal.value=id
  nextTick(()=>{if(!dialog.value.open)dialog.value.showModal();dialog.value.querySelector('[autofocus]')?.focus()})
}
function close(){modal.value='';dialog.value?.close()}
function createPanel(k='',place=''){
  name.value='';kind.value=k||'assistant';pluginType.value='工作台';slot.value=place;show('create')
}
function openSwap(k){slot.value=k;filters.value='';show('swap')}
function create(){
  if(!newName.value||nameIssue.value)return
  const r=object(kind.value,'demo'+(++sequence),newName.value,kind.value==='plugin'?pluginType.value:null)
  if(r.kind==='plugin'&&r.type!=='工作台')Object.assign(r,{
    '会话扩展':{key:'drawingId',text:'添加批注'},'资源扩展':{key:'libraryId',text:'检索规范'},'连接器':{key:'partId',text:'查询物料'}
  }[r.type])
  rows.value.unshift(r)
  if(slot.value)use(r);else {close();edit(r)}
}
function use(r){
  if(!compatible(r))return
  if(r.kind==='assistant'&&!linked(r)&&profiles.value[r.id]){compose(r.id);return}
  links.value[r.kind]=r.id
  remember()
  close();scenario(r.kind)
  toast('已将「'+r.name+'」用于本次联调，工作门户未变更。')
}
function tryInScene(){
  if(linked(shown.value))scenario(shown.value.kind)
  else if(shown.value.kind==='assistant')compose(shown.value.id)
  else show('replace')
}
function removePrompt(r){victim.value=r;show('remove')}
function remove(){
  const i=rows.value.indexOf(victim.value)
  if(i>=0&&removable(victim.value))rows.value.splice(i,1)
  close();toast('已从开发列表删除。刷新后恢复演示数据。')
}
function removable(r){
  return !linked(r)&&!Object.values(liveLinks.value).includes(r.id)&&!pending.value?.rows.some(o=>o.id===r.id)
}
function revert(){
  const key=active.value
  if(isScene.value&&links.value[key]!==liveLinks.value[key]){
    links.value[key]=liveLinks.value[key]
    remember()
  }else if(old(shown.value.id))Object.assign(shown.value,clone(old(shown.value.id)))
  close();toast('已还原本项，其他草稿保留。')
}
function preview(){
  if(!passed.value||!changes.value.length||pending.value)return
  show('preview')
}
function submit(){
  if(!passed.value||!changes.value.length||pending.value)return
  pending.value=clone({rows:path.map(k=>draft.value[k]),diff:diff.value,links:links.value,cases:report.value,impact:impact.value})
  notice.value='';show('done')
}
function accept(){
  const p=pending.value;if(!p)return
  // 仅在本地样本上应用本次冻结的对象。开发者后来修改的草稿仍留在 rows。
  for(const o of p.rows){
    const existing=old(o.id)
    if(existing)Object.assign(existing,clone(o));else base.value.push(clone(o))
  }
  liveLinks.value={...p.links};pending.value=null;feedback.value='';published.value=true;notice.value='';workTest.value=null
  close();toast('演示环境已更新，可以回到工作门户验证。')
}
function sendBack(){
  notice.value='管理员已退回，请核对变更范围后重新提交。';pending.value=null;close();toast('已退回开发，草稿保留。')
}
function download(data,label){
  const url=URL.createObjectURL(new Blob([JSON.stringify({description:'原型演示清单，不可作为安装包使用',...data},null,2)],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download=label+'-演示清单.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)
}
const steps=computed(()=>outcome.value?.steps||[])
function changeSample(i){sample.value=i;workTest.value=null}
function replay(){sample.value=noteId.value;scenario('flow',true)}
function back(){go('home')}
const popTitle=computed(()=>({
 assemble:'组合试跑 · 工艺卡送审',create:slot.value?'新建'+labels[slot.value]+'并带回':'新建开发对象',swap:'选择'+labels[slot.value],
 remove:'删除开发对象',revert:'放弃这项修改',replace:'加入工艺卡送审',preview:'核对本次交付',
 done:'已生成待核对记录',approve:'应用到演示环境',feedback:'反馈本次结果',overview:'与工作门户对比'
}[modal.value]))
const userNames={dev:'林知远 · FDE',worker:'周可欣 · 工艺员',admin:'陈亦航 · 管理员'}
const triggered=computed(()=>mode.value==='work'&&workTest.value&&workTest.value.id===current.value.id)
const prompt=ref('')
function share(){
  feedback.value=prompt.value.trim()
  if(!feedback.value)return
  close();toast('反馈已保留在本次演示中。')
}
const noteId=ref(0)
function workFeedback(){
  prompt.value='工艺卡 '+current.value.id+' 应'+current.value.expected+'，预检结果为'+workTest.value.end+'。'
  show('feedback')
}
const progress = computed(()=>pending.value?'待管理员核对':changes.value.length?'有未交付的修改':approved.value?'样本已通过':'工艺员反馈')
</script>

<template>
  <header class="top">
    <div class="bar">
      <button class="brand" @click="setRole(role)" aria-label="返回当前身份首页"><PlatformMark logo=""/><strong>企业 AI 应用中台</strong></button>
      <nav v-if="role!=='admin'">
        <button :aria-current="mode==='work'?'page':undefined" :class="{chosen:mode==='work'}" @click="go('work')"><BriefcaseBusiness/>工作</button>
        <button v-if="role==='dev'" :aria-current="mode!=='work'?'page':undefined" :class="{chosen:mode!=='work'}" @click="go(mode==='work'?lastMode:'home')"><CodeXml/>开发</button>
      </nav>
      <strong v-else>管理后台</strong>
      <div class="right profile"><span class="demo">交互演示</span><label class="who"><span class="avatar">{{userNames[role][0]}}</span><select aria-label="切换演示身份" :value="role" @change="setRole($event.target.value)"><option v-for="(label,value) in userNames" :key="value" :value="value">{{label}}</option></select><ChevronDown/></label></div>
    </div>
  </header>
  <main v-if="mode==='home'" class="page home">
    <div class="spread pageHeading"><h1>开发空间</h1><div class="actions">
      <button class="secondary" @click="compose()"><Network/>组合试跑</button>
      <button class="primary" @click="createPanel(category)"><Plus/>新建对象</button>
    </div></div>
    <div class="panel hero">
      <div class="spread">
        <div class="heroText">
          <div class="eyebrow"><span class="pulse"></span>{{draft.plugin.name}} <ChevronRight/> {{progress}}</div>
          <h2>{{pending?'工艺卡送审已提交核对':feedback?(changes.length?'工艺卡送审 · '+(passed?'联调通过':'待复核'):'工艺卡 A 超限后仍进入审批'):'工艺卡送审'}}</h2>
          <p>{{notice||feedback||'查看从工艺卡发起到审批分支的完整执行过程。'}}</p>
        </div>
        <button v-if="pending" class="secondary" @click="setRole('admin')">模拟管理员核对 <ArrowRight/></button>
        <button v-else class="primary" @click="replay()">{{changes.length?'继续联调':feedback?'复现并定位':'查看运行结果'}} <ArrowRight/></button>
      </div>
      <div class="ribbon" aria-label="工艺卡送审的五个关联对象">
        <template v-for="(k,i) in path" :key="k">
          <ChevronRight class="join" v-if="i"/>
          <button :class="['tile',k]" @click="scenario(k)">
            <span class="symbol"><component :is="icons[k]"/></span>
            <span class="stack"><small>{{verbs[k]}} · {{k==='plugin'?'工作台插件':labels[k]}}</small><b>{{draft[k].name}}</b></span>
          </button>
        </template>
      </div>
    </div>
    <div class="listBar"><h2>开发对象 <small>{{recentList.length}}</small></h2>
      <div class="tools"><FilterTabs v-model="category" label="按类型筛选" :options="navTypes"/>
        <label class="search"><Search/><input type="search" placeholder="搜索对象" aria-label="搜索开发对象" v-model="query"/><button v-if="query" @click="query=''" aria-label="清除搜索"><X/></button></label>
      </div>
    </div>
    <div class="directory">
      <div class="row thead"><span>名称</span><span>类型</span><span>使用位置</span><span>当前状态</span><span/></div>
      <div v-for="r in recentList" :key="r.id" class="row">
        <button class="itemname" @click="edit(r)"><span :class="['symbol',r.kind]"><component :is="icons[r.kind]"/></span><b>{{r.name}}</b></button>
        <span class="kind">{{r.kind==='plugin'?r.type:labels[r.kind]}}</span>
        <button v-if="linked(r)" class="link small" @click="scenario(r.kind)">工艺卡送审 <ArrowUpRight/></button><span class="sub location" v-else>{{liveLinks[r.kind]===r.id?'工艺卡送审 · 仅工作端':'独立开发'}}</span>
        <span class="rowState" :class="{blue:changed(r)}">{{changed(r)?'草稿':liveLinks[r.kind]===r.id?'已应用':linked(r)?'联调中':'可复用'}}</span>
        <div class="actions"><button v-if="removable(r)" class="icon delete" :aria-label="'删除'+r.name" @click="removePrompt(r)"><Trash2/></button><button class="icon" @click="edit(r)" :aria-label="'打开'+r.name"><ChevronRight/></button></div>
      </div>
      <div v-if="!recentList.length" class="empty">没有符合条件的开发对象</div>
    </div>
  </main>
  <main v-else-if="isScene||mode==='single'" class="page editor">
    <div class="crumb"><button @click="back">开发空间</button><ChevronRight/><span>{{isScene?'工艺卡送审联调':labels[shown.kind]}}</span></div>
    <div class="spread pageHeading">
      <div class="stack">
        <h1>{{isScene?'工艺卡送审':shown.name}}</h1>
        <p v-if="isScene">{{feedback||'从工作台建立会话，按工序规范校核后提交审批。'}}</p>
        <p v-else>{{linked(shown)?'此对象也用于工艺卡送审，修改将同步到联调草稿。':'可在这里独立测试，草稿仅在本次演示中保留。'}}</p>
      </div>
      <div class="actions">
        <button v-if="isScene&&!changes.length" class="secondary" @click="compose()"><Network/>调整组合</button>
        <button v-else-if="isScene" class="secondary" @click="show('overview')"><GitCompareArrows/>对比变更 <b>{{changes.length}}</b></button>
        <button v-else class="secondary" @click="download({object:shown},shown.name)"><FileDown/>导出样例</button>
        <button v-if="isScene&&pending" class="primary" @click="setRole('admin')">管理员核对 <ArrowRight/></button>
        <button v-else-if="isScene&&passed&&changes.length" class="primary" @click="preview">核对交付 <ArrowRight/></button>
        <button v-else-if="isScene" class="primary" @click="retry"><Play/>{{lastValid?'重新联调':result?'用原样本再试':'运行联调'}}</button>
        <button v-else-if="compatible(shown)" class="primary" @click="tryInScene()">{{linked(shown)?'回到送审联调':'在送审中试用'}}<ArrowRight/></button>
      </div>
    </div>
    <div v-if="notice" class="callout">{{notice}}</div>
    <div v-if="isScene" class="ribbon flowpath" aria-label="本次联调使用的对象">
      <template v-for="(k,i) in path" :key="k">
        <ChevronRight class="join" v-if="i"/>
        <button :aria-label="labels[k]+' · '+draft[k].name" :aria-pressed="active===k" :class="['tile',k,{active:active===k,problem:outcome&&!outcome.pass&&outcome.kind===k}]" @click="focusObject(k)">
          <span class="symbol"><component :is="icons[k]"/></span>
          <span class="stack"><small>{{verbs[k]}} · {{k==='plugin'?'工作台插件':labels[k]}}</small><b>{{draft[k].name}}</b></span>
          <small class="mini">{{k==='plugin'?'工作台':labels[k]}}</small>
          <span class="flag" v-if="changes.includes(k)" aria-label="有修改"></span>
        </button>
      </template>
    </div>
    <button v-if="isScene&&lastValid" :class="['mobileResult',outcome.pass?'ok':'bad']" @click="trial.scrollIntoView({block:'start'})">
      <span>{{current.title}} · {{outcome.end}}<small v-if="!outcome.pass">预期{{current.expected}}</small></span>
      <span>{{hits}} / 4 符合预期 <ChevronDown/></span>
    </button>
    <div class="editorGrid">
      <article class="panel editBox">
        <div class="spread">
          <div class="titleIcon"><span :class="['symbol',shown.kind]"><component :is="icons[shown.kind]"/></span><div class="stack">
            <h2>{{shown.name}}</h2><small>{{shown.kind==='plugin'?shown.type:labels[shown.kind]}} · {{changed(shown)?'草稿已暂存':isScene&&changes.includes(active)?'本次换用':'已保存内容'}}</small>
          </div></div>
          <button v-if="isScene" class="secondary small" @click="openSwap(active)"><Replace/>换用或新建</button>
        </div>
        <ObjectEditor :item="shown" :key="shown.id"/>
        <div v-if="issue(shown)" class="badText">{{issue(shown)}}</div>
        <div class="metaRow">
          <span class="sub"><ShieldCheck/>本次编辑不会改变工作门户</span>
          <button v-if="(isScene&&changes.includes(active))||(!isScene&&changed(shown)&&old(shown.id))" class="link small" @click="show('revert')"><RotateCcw/>还原本项</button>
        </div>
        <div class="related" v-if="isScene&&active==='assistant'">
          <div class="spread"><h3>助理使用的能力</h3><button class="link small" @click="compose()">调整组合 <ChevronRight/></button></div>
          <button class="refrow" v-for="k in abilities" :key="k" @click="focusObject(k)">
            <component :is="icons[k]"/>{{draft[k].name}}<small>{{labels[k]}}</small><ChevronRight/>
          </button>
        </div>
        <div v-else-if="!isScene&&shown.kind==='assistant'" class="related">
          <div class="spread"><h3>送审时使用的能力</h3><button class="link small" @click="compose(shown.id)">组合试跑 <ChevronRight/></button></div>
          <template v-if="profiles[shown.id]">
            <button class="refrow" v-for="k in abilities" :key="k" @click="compose(shown.id)">
              <component :is="icons[k]"/>{{row(profiles[shown.id][k])?.name||'请选择'+labels[k]}}<small>{{labels[k]}}</small><ChevronRight/>
            </button>
          </template>
          <p v-else class="minor">尚未选用技能、工具或工作流。可从工艺卡送审样例选取。</p>
        </div>
        <div v-else-if="isScene" class="related trail">
          <button v-if="active!=='plugin'" @click="focusObject('assistant')"><CornerDownRight/>查看调用方 · {{draft.assistant.name}}</button>
          <button v-else @click="focusObject('assistant')"><ArrowRight/>打开绑定的助理 · {{draft.assistant.name}}</button>
        </div>
      </article>
      <aside v-if="!isScene&&!compatible(shown)" class="panel trial">
        <ExtensionTrial :item="shown" :key="shown.id"/>
      </aside>
      <aside v-else ref="trial" class="panel trial">
        <div class="spread">
          <h2>{{isScene?'联调结果':'单独测试'}}</h2><small>{{isScene&&lastValid?hits+' / 4 符合预期':'仅用模拟数据'}}</small>
        </div>
        <div class="samples"><button v-for="(c,i) in examples" :class="{active:sample===i}" :aria-pressed="sample===i" :key="i" @click="changeSample(i)">
          <small>{{c.title}}</small>
          <span>{{c.value==null?'缺实测值':(c.value-10).toFixed(2)+' mm'}}</span>
          <component v-if="isScene&&lastValid" :class="report[i].pass?'okText':'badText'" :is="report[i].pass?CheckCircle2:CircleAlert"/>
        </button></div>
        <div v-if="isScene" aria-live="polite">
          <template v-if="lastValid">
            <div :class="['verdict',outcome.pass?'ok':'bad']">
              <div class="spread"><b>{{outcome.pass?'结果符合预期':'与预期不符'}}</b><small>{{current.part}}</small></div>
              <p>预期 <b>{{current.expected}}</b>，实际 <b>{{outcome.end}}</b></p>
              <p>{{outcome.why}}</p>
              <p v-if="changes.length&&before[sample].end!==outcome.end" class="difference">工作门户 · {{before[sample].end}}　→　本次联调 · {{outcome.end}}</p>
              <button v-if="active!==outcome.kind" class="explain" @click="focusObject(outcome.kind)">查看{{draft[outcome.kind].name}} <ArrowRight/></button>
            </div>
            <div class="trace">
              <button v-for="(s,i) in steps" :key="s.key" :class="{active:active===s.key,alert:!outcome.pass&&s.key===outcome.kind}" @click="focusObject(s.key)">
                <span class="step">{{i+1}}</span><span class="stack"><b>{{draft[s.key].name}}</b><small>{{s.value}}</small></span><ChevronRight/>
              </button>
            </div>
            <button v-if="!passed&&outcome.pass" class="secondary full" @click="changeSample(fail);focusObject(outcome.kind)">查看未通过的样本 <ArrowRight/></button>
            <p v-if="passed" class="minor">模拟校验了字段传递和分支去向，未调用模型验证指令。</p>
          </template>
          <template v-else>
            <div class="expected"><FileText/><div><b>{{current.title}} · {{current.part}}</b><p>目标值 10.00 mm　实测值 {{current.value??'缺失'}}</p><p>预期去向　{{current.expected}}</p></div></div>
            <p class="minor">{{result?'配置已修改，原测试结果已失效。':'一次验证超限、正常、临界值和缺值四种情况。'}}</p>
            <button v-if="pending" class="secondary full" @click="test()"><Play/>测试当前草稿</button>
          </template>
        </div>
        <template v-else>
          <div class="expected"><FileText/><div><b>{{current.title}} · {{current.part}}</b><p>目标值 10.00 mm　实测值 {{current.value??'缺失'}}</p></div></div>
          <button class="primary full" @click="testOne"><Play/>{{['assistant','skill'].includes(shown.kind)?'检查内容':'试一下'}}</button>
          <div v-if="soloFresh" :class="['verdict',soloRun.pass?'ok':'bad']" aria-live="polite"><b>{{soloRun.pass?'模拟结果':'请核对配置'}}</b><p>{{soloRun.msg}}</p></div>
          <p v-else-if="soloRun" class="minor">输入已修改，请重新测试。</p>

        </template>
      </aside>
    </div>
  </main>
  <main v-else-if="mode==='work'" class="page narrow">
    <div class="spread pageHeading"><div class="stack"><small>工作台 ／ {{live.plugin.name}}</small><h1>工艺卡预检</h1></div>
      <button v-if="role==='dev'" class="secondary" @click="scenario('flow',true,false)">带入开发 <ArrowRight/></button>
    </div>
    <div class="business">
      <div class="panel cases"><h3>我的工艺卡</h3>
        <button v-for="(c,i) in examples" :class="{active:sample===i}" @click="changeSample(i)" :key="i">
          <FileText/><span class="stack"><b>{{c.title}}</b><small>{{c.part}}</small></span>
        </button>
      </div>
      <article class="panel businessBody">
        <div class="spread"><h2>{{current.title}} · {{current.part}}</h2><small>已生效的配置</small></div>
        <div class="measurements">
          <div><small>目标值</small><strong>10.00 <small>mm</small></strong></div><div><small>实测值</small><strong>{{current.value??'未填写'}} <small v-if="current.value">mm</small></strong></div>
          <div><small>绝对偏差</small><strong>{{current.value?(current.value-10).toFixed(2):'—'}} <small v-if="current.value">mm</small></strong></div>
        </div>
        <button class="primary" @click="workTest={id:current.id,...run(live,current)}"><Play/>{{live.plugin.text}} · 模拟</button>
        <div class="verdict" v-if="triggered" :class="workTest.pass?'ok':'bad'">
          <b>预检结果 · {{workTest.end}}</b><p>{{workTest.why}}</p>
          <p v-if="!workTest.pass">按工艺要求，此卡应{{current.expected}}。</p>
        </div>
        <button v-if="triggered&&!workTest.pass" class="link trail" @click="workFeedback"><MessageSquareText/>反馈偏差</button>
        <p class="minor">{{live.assistant.name}} · 仅预检，不会发起真实审批。</p>
      </article>
    </div>
  </main>
  <main class="page narrow" v-else>
    <div class="spread pageHeading"><h1>交付核对</h1><span class="demo">模拟管理员</span></div>
    <article class="panel businessBody" v-if="pending">
      <h2>工艺卡送审</h2><p class="minor">林知远提交的演示快照 · {{pending.diff.length}} 项变更</p>
      <div class="diff" v-for="d in pending.diff" :key="d.k"><b>{{labels[d.k]}} · {{d.sameId?'内容变更':'引用变更'}}</b><del>{{d.from}}</del><ins>{{d.to}}</ins></div>
      <h3>样本去向</h3>
      <div class="reviewline" v-for="c in pending.impact" :key="c.title"><CheckCircle2 class="okText"/>{{c.title}} · {{c.from===c.to?c.to+'（不变）':c.from+' → '+c.to}}</div>
      <p class="minor">只更新本次演示。正式交付需分别办理插件安装、企业资源绑定和成员授权。</p>
      <div class="actions"><button class="secondary" @click="sendBack">退回开发</button><button class="primary" @click="show('approve')">应用变更</button></div>
    </article>
    <div v-else class="panel businessBody"><h2>{{published?'工艺卡送审已更新':'没有待核对的变更'}}</h2>
      <p class="minor">{{published?'可以用工艺员身份查看工作门户的预检结果。':'切换到开发身份，完成联调后可在这里查看。'}}</p>
      <button v-if="published" class="primary" @click="sample=0;setRole('worker')">以工艺员身份验证 <ArrowRight/></button>
      <button v-else class="secondary" @click="setRole('dev')">返回开发</button>
    </div>
  </main>
  <dialog ref="dialog" aria-labelledby="pop-title" @cancel="close" @click.self="close">
    <div class="dialogBody">
      <div class="spread"><h2 id="pop-title">{{popTitle}}</h2><button class="icon" aria-label="关闭弹窗" @click="close"><X/></button></div>
      <form v-if="modal==='assemble'" @submit.prevent="assemble">
        <p class="minor">从工作台发起送审。选择助理后，会带入它在此场景使用的技能、工具和工作流。</p>
        <label class="field">在哪发起
          <select v-model="proposed.plugin" aria-label="选择工作台"><option v-for="r in choiceRows('plugin')" :key="r.id" :value="r.id">{{r.name}}</option></select>
        </label>
        <label class="field">交给哪位助理
          <select :value="proposed.assistant" @change="pickAssistant($event.target.value)" aria-label="选择助理"><option v-for="r in choiceRows('assistant')" :key="r.id" :value="r.id">{{r.name}}</option></select>
        </label>
        <div class="combo">
          <h3>{{profiles[proposed.assistant]?'随助理带入的能力':'新助理可沿用本次搭配'}}</h3>
          <label v-for="k in abilities" :key="k" :class="['field',k]">
            <span><component :is="icons[k]"/>{{verbs[k]}}</span>
            <select v-model="proposed[k]" :aria-label="'选择'+labels[k]">
              <option value="" disabled>请选择{{labels[k]}}</option>
              <option v-for="r in choiceRows(k)" :key="r.id" :value="r.id">{{r.name}}</option>
            </select>
          </label>
        </div>
        <p v-if="!ready" class="minor badText">有配套对象已移除，请重新选择。</p>
        <p v-else class="minor">{{picks.length?'将替换本次联调中的'+picks.map(k=>labels[k]).join('、')+'。':'使用当前搭配。'}}保留各对象草稿，工作门户不受影响。</p>
        <div class="dialogActions"><button type="button" class="secondary" @click="close">取消</button><button class="primary" :disabled="!ready"><Play/>试跑四张工艺卡</button></div>
      </form>
      <form v-if="modal==='create'" @submit.prevent="create">
        <div v-if="!slot" class="choices">
          <button type="button" v-for="k in types" :key="k" :class="['choice',k,{active:kind===k}]" :aria-pressed="kind===k" @click="kind=k">
            <span class="symbol"><component :is="icons[k]"/></span><span class="stack"><b>{{labels[k]}}</b><small>{{captions[k]}}</small></span><Check v-if="kind===k"/>
          </button>
        </div>
        <label class="field" v-if="kind==='plugin'&&!slot">插件类型<select v-model="pluginType"><option v-for="t in ['工作台','资源扩展','会话扩展','连接器']" :key="t">{{t}}</option></select></label>
        <label class="field">名称<input autofocus v-model="name" maxlength="32" :placeholder="'填写'+labels[kind]+'名称'"/></label>
        <p v-if="nameIssue" class="badText">{{nameIssue}}</p>
        <p class="minor">{{kind==='plugin'&&pluginType!=='工作台'?'从'+pluginType+'样例开始编辑。':'从工艺卡样例开始编辑。'}}{{slot?'仅替换本次试跑的引用，原对象保留。':'创建后可单独测试，或带入适用的场景。'}}</p>
        <div class="dialogActions"><button type="button" class="secondary" @click="slot?openSwap(slot):close()">{{slot?'返回选择':'取消'}}</button>
          <button class="primary" :disabled="!newName||!!nameIssue">{{slot?'新建并带回':'创建并编辑'}}</button></div>
      </form>
      <template v-if="modal==='swap'">
        <p class="minor">{{slot==='assistant'?'选择已有助理后，可以核对随它带入的能力。新建助理沿用本次搭配。':'替换本次联调使用的'+(slot==='plugin'?'工作台':labels[slot])+'，保留现有草稿。'}}</p>
        <label class="search wide"><Search/><input type="search" v-model="filters" aria-label="搜索可用对象" placeholder="搜索名称"/><button v-if="filters" @click="filters=''" aria-label="清除搜索"><X/></button></label>
        <div class="choices">
          <button v-for="r in options" :key="r.id" :class="['choice',r.kind,{active:linked(r)}]" @click="use(r)">
            <span class="symbol"><component :is="icons[r.kind]"/></span><span class="stack"><b>{{r.name}}</b><small>{{messageFor(r)}}</small></span>
            <small v-if="linked(r)">已选</small><ArrowRight v-else/>
          </button>
          <p v-if="!options.length" class="empty">未找到匹配名称</p>
        </div>
        <button class="secondary full" @click="createPanel(slot,slot)"><Plus/>新建{{slot==='plugin'?'工作台':labels[slot]}}并带回</button>
      </template>
      <template v-if="modal==='remove'">
        <p>确认从本次演示删除「{{victim.name}}」？刷新页面将恢复预置对象。</p>
        <div class="dialogActions"><button class="secondary" @click="close">取消</button><button class="primary danger" @click="remove">确认删除</button></div>
      </template>
      <template v-if="modal==='revert'">
        <p v-if="isScene&&links[active]!==liveLinks[active]">重新选用「{{live[active].name}}」。两个对象各自的草稿都会保留，其他搭配不变。</p>
        <p v-else>将「{{shown.name}}」恢复到已保存的内容。该对象未交付的编辑将被清除。</p>
        <div class="dialogActions"><button class="secondary" @click="close">取消</button><button class="primary" @click="revert">还原当前项</button></div>
      </template>
      <template v-if="modal==='replace'">
        <p>在本次联调中，用「{{shown.name}}」替换「{{draft[shown.kind].name}}」。两个对象均保留，工作门户仍使用已生效的配置。</p>
        <div class="dialogActions"><button class="secondary" @click="close">取消</button><button class="primary" @click="use(shown)">带入联调</button></div>
      </template>
      <template v-if="modal==='preview'||modal==='overview'">
        <p class="minor">工艺卡送审 · {{changes.length}} 项修改，{{5-changes.length}} 项沿用当前配置</p>
        <div v-if="!diff.length" class="empty">没有修改，本次联调使用已生效的内容。</div>
        <div class="diff" v-for="d in diff" :key="d.k"><b>{{labels[d.k]}} · {{d.sameId?'修改内容':'替换引用'}}</b><del>{{d.from}}</del><ins>{{d.to}}</ins></div>
        <template v-if="modal==='preview'">
          <div class="reviewline okText"><CheckCircle2/>四张样本均符合预期</div>
          <div class="impact" v-for="c in impact" :key="c.title">
            <span>{{c.title}}</span><span>{{c.from}}</span><ArrowRight/>
            <b :class="{okText:c.from!==c.to}">{{c.to}}</b><small>{{c.from===c.to?'不变':'变更'}}</small>
          </div>
          <p class="minor">仅模拟交给管理员核对，不发送消息、不改变线上原件。正式交付时，工具和插件按 bundle 管理，工作流依赖目标引擎。</p>
          <div class="dialogActions"><button class="secondary" @click="download({diff,impact,cases:report},'送审变更')"><FileDown/>导出对照</button><button class="primary" @click="submit">交给管理员核对</button></div>
        </template>
        <button v-else class="secondary full" @click="close">返回编辑</button>
      </template>
      <template v-if="modal==='done'"><p>工作门户仍沿用原规则。管理员核对的是这次提交的内容，后续编辑仅保留在开发草稿中。</p>
        <div class="dialogActions"><button class="secondary" @click="close">留在开发</button><button class="primary" @click="setRole('admin')">模拟管理员核对 <ArrowRight/></button></div>
      </template>
      <template v-if="modal==='approve'"><p>确认将 {{pending.diff.length}} 项变更应用到演示工作门户？刷新后恢复初始配置。</p>
        <div class="dialogActions"><button class="secondary" @click="close">取消</button><button class="primary" @click="accept">确认应用</button></div>
      </template>
      <template v-if="modal==='feedback'">
        <label class="field">预期结果<textarea v-model="prompt" maxlength="140" rows="3"/></label>
        <p class="minor">随反馈保留{{current.title}}的测试数值和预检结果，仅用于本地演示。</p>
        <div class="dialogActions"><button class="secondary" @click="close">取消</button><button class="primary" :disabled="!prompt.trim()" @click="noteId=sample;share()">记录反馈</button></div>
      </template>
    </div>
  </dialog>
  <div v-if="msg" role="status" class="toast"><CheckCircle2/>{{msg}}</div>
</template>
