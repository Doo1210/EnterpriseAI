<script setup>
import { ref, computed, nextTick, watch } from 'vue'
import { ArrowUp, ArrowRight, ArrowLeft, Check, CheckCircle2, ChevronRight, ChevronDown, CircleAlert, CodeXml, CopyCheck, CornerDownRight, FilePenLine, Folder, PanelLeft, PanelRight, Plus, SquarePen, Undo2, X, Search, AtSign, Sparkles, Maximize2, Minimize2, Network, Play, Download, Trash2, MessageSquare, NotebookTabs, GitBranch, UserRoundCheck, FileCheck2, SlidersHorizontal, ExternalLink } from 'lucide-vue-next'
import {resourceIcons,extensionMenuIcon} from '@/resourceNavigation'
import PlatformMark from '@/components/PlatformMark.vue'
import FilterTabs from '@/components/FilterTabs.vue'
import ObjectEditor from '../development-studio/ObjectEditor.vue'
import ExtensionTrial from '../development-studio/ExtensionTrial.vue'
import { sampleFrom, seed, labels, clone, issue, path, examples, unit, guess, who, reply, history, chat, fresh, evaluate, stamp, display, fromText, newTypes, promptExamples, nouns } from './model.mjs'

const icons={assistant:resourceIcons.助理,skill:resourceIcons.技能,tool:resourceIcons.工具,flow:extensionMenuIcon('workflow'),plugin:resourceIcons.能力扩展}
const kinds=['skill','tool','flow','assistant','plugin']
const modes=[{value:'talk',label:'讨论'},{value:'dev',label:'开发'}]
const explanations={skill:'沉淀业务做法',tool:'定义输入和输出',assistant:'设定职责与能力',flow:'编排判断和分支',plugin:'扩展工作台或会话'}
const tabs=[{value:'design',label:'编辑'},{value:'links',label:'关联对象'},{value:'run',label:'试跑'}]
const pool=ref(clone(seed)), all=ref(history()), business=ref([chat('w','工艺卡审批说明','',[who('偏差恰好 0.20 mm 时怎么办？'),reply('按这份样例，偏差恰好 0.20 mm 时照常提交审批。超过 0.20 mm 时转人工复核。')])])
const developer=ref(true), threads=computed(()=>developer.value?all.value:business.value)
const id=ref('a'), current=computed(()=>threads.value.find(t=>t.id===id.value)||threads.value[0])
const dev=computed(()=>developer.value&&current.value.mode==='dev')
const get=id=>pool.value.find(r=>r.id===id)
const target=computed(()=>get(current.value.target))
const isWide=window.matchMedia('(min-width: 1061px)')
const narrow=ref(!isWide.matches),nav=ref(isWide.matches),large=ref(false),sheet=ref(false)
isWide.addEventListener('change',event=>{narrow.value=!event.matches;nav.value=event.matches;sheet.value=false;large.value=false})
const hasPanel=computed(()=>dev.value&&target.value&&current.value.open)
const pane=computed(()=>hasPanel.value&&(!narrow.value||sheet.value))
const base=r=>seed.find(x=>x.id===r.id)
const changed=r=>stamp(base(r))!==stamp(r)
const drafts=computed(()=>pool.value.filter(changed))
const inSet=r=>!!r&&current.value.links[r.kind]===r.id
const canJoin=r=>r.kind!=='plugin'||r.type==='工作台'
const graph=computed(()=>Object.fromEntries(path.map(k=>[k,get(current.value.links[k])])))
const report=computed(()=>current.value.report)
const cards=computed(()=>current.value.custom?[...examples,current.value.custom]:examples)
const basis=computed(()=>stamp([graph.value,cards.value]))
const freshReport=computed(()=>report.value?.basis===basis.value)
const check=ref({}),validDelta=computed(()=>Number.isFinite(check.value.delta)&&check.value.delta>=0&&check.value.delta<=1000&&Number(check.value.delta.toFixed(2))===check.value.delta)
function useSample(text){
  check.value=sampleFrom(text)
  show('sample')
}
function saveSample(){
  if(!validDelta.value)return
  const t=current.value
  t.custom={title:'对话样本',id:'chat',part:'来自消息',value:Number((10+check.value.delta).toFixed(2)),expected:check.value.expected,source:check.value.source}
  select(t.links.flow)
  tryNow()
  t.active=cards.value.length-1
}
function dropSample(){
  current.value.custom=null
  tryNow()
}
const score=computed(()=>report.value?.cases.filter(r=>r.pass).length||0)
const outcome=computed(()=>report.value?.cases[current.value.active])
const records=ref([]),saved=computed(()=>records.value.some(r=>r.basis===basis.value))
const dialog=ref(),popup=ref(''),messageText=ref(),timeline=ref(),scrollBox=ref()
const query=ref(''),category=ref(''),newType=ref('skill'),subtype=ref('工作台'),name=ref(''),candidate=ref(''),snapshot=ref()
const snackbar=ref(''),swapping=ref(''),solo=ref(),selected=ref(0)
const soloCurrent=computed(()=>solo.value&&solo.value.basis===stamp(target.value)&&solo.value.num===selected.value)
let uid=0,timer
const draftCount=computed(()=>drafts.value.length)
const nameError=computed(()=>name.value.trim()&&pool.value.some(r=>r.kind===newType.value&&r.name===name.value.trim()))
function toast(s){snackbar.value=s;clearTimeout(timer);timer=setTimeout(()=>snackbar.value='',2500)}
function scroll(){nextTick(()=>{const node=timeline.value;if(node)node.scrollTop=node.scrollHeight})}
function resetPanel(){large.value=false;sheet.value=false;if(narrow.value)nav.value=false}
function switchTo(t){snackbar.value='';id.value=t.id;resetPanel();scroll()}
function changeRole(){
  close()
  switchTo(threads.value[0])
}
function createChat(){
  let c=threads.value.find(t=>!t.messages.length&&!t.title&&!t.input&&!t.target)
  if(!c){c=chat('thread'+(++uid),'');threads.value.unshift(c)}
  switchTo(c);nextTick(()=>messageText.value?.focus())
}
function changeMode(value){
  if(!developer.value)return
  current.value.mode=value
  current.value.open=value==='dev'&&!!target.value
  resetPanel();scroll()
}
function show(p){popup.value=p;nextTick(()=>{if(!dialog.value.open)dialog.value.showModal();dialog.value.querySelector('[autofocus]')?.focus()})}
function close(){dialog.value?.close();popup.value=''}
function select(id,tab='design',bring=true){
  if(!developer.value||!get(id))return
  const t=current.value
  if(t.target&&id!==t.target)t.prior.push(t.target)
  t.mode='dev';t.target=id;t.tab=tab;t.open=true
  t.refs=t.refs.filter(v=>v!==id)
  sheet.value=bring;solo.value=null
  if(narrow.value)nav.value=false
  close()
  nextTick(()=>{if(scrollBox.value)scrollBox.value.scrollTop=0})
}
function previous(){
  const t=current.value,prev=t.prior.pop()
  if(prev){select(prev);t.prior.pop()}
}
function closePanel(){current.value.open=false;large.value=false;sheet.value=false}
function picker(kind='select',k=''){
  category.value=k;query.value='';swapping.value=kind==='swap'?k:''
  show(kind)
}
const options=computed(()=>pool.value.filter(r=>
  (category.value===''||r.kind===category.value)&&(!swapping.value||canJoin(r))&&
  (r.name+labels[r.kind]+(r.type||'')).toLowerCase().includes(query.value.trim().toLowerCase())))
function addRef(r){
  const c=current.value
  if(!c.refs.includes(r.id)&&r.id!==c.target)c.refs.push(r.id)
  close();nextTick(()=>messageText.value?.focus())
}
function choose(r){
  if(popup.value==='attach')addRef(r)
  else if(popup.value==='swap')join(r)
  else select(r.id)
}
function newObject(k='skill',replace='',prefill=''){
  newType.value=k;swapping.value=replace;name.value=prefill.slice(0,30);subtype.value='工作台';show('create')
}
function create(){
  if(nameError.value||!name.value.trim())return
  const r=fresh(newType.value,'draft'+(++uid),name.value.trim(),subtype.value)
  pool.value.unshift(r)
  if(swapping.value)join(r)
  else select(r.id)
  const t=current.value
  t.messages.push(reply('已用样例创建独立草稿。可以直接编辑，也可以告诉我想怎么改。',{target:r.id}))
  if(!t.title)t.title='开发'+r.name
  scroll()
}
function join(r){
  current.value.links[r.kind]=r.id
  select(r.id)
  toast('已更新本会话的送审样例，其他会话搭配不变。')
}
function proposeOrOpen(text,r){
  const patch=fromText(r,text)
  if(patch)return reply('先看一下变更。确认后写入「'+r.name+'」的草稿。',{patch})
  if(!r)return reply('这次还没有选择编辑对象。可以打开已有对象，也可以从样例创建。',{pick:true})
  return reply('当前编辑「'+r.name+'」。可以直接在编辑区改，也可以试试下面的指令。',{target:r.id,hint:promptExamples[r.kind]})
}
function turn(m){
  select(m.target,'design',!m.request||!fromText(get(m.target),m.request))
  if(m.request){
    const patch=fromText(get(m.target),m.request)
    if(patch){current.value.messages.push(reply('这是根据上一条要求生成的修改建议。',{patch}));scroll()}
  }
}
function send(){
  const t=current.value,text=t.input.trim();if(!text)return
  const refs=dev.value?[...t.refs]:[]
  if(!t.title)t.title=text.slice(0,22)
  t.messages.push(who(text,{refs,focus:dev.value?t.target:''}));t.input='';if(dev.value)t.refs=[]
  const guessed=guess(text,pool.value,t.links)
  if(!developer.value)t.messages.push(reply('这里演示工艺卡预检。标准为偏差大于 0.20 mm 转人工复核，等于或低于该值时照常审批，缺值退回补录。'))
  else if(!dev.value){
    const r=get(guessed||t.target)
    if(!r)t.messages.push(reply('本地样例支持讨论工艺卡送审、工具字段和图纸批注。你也可以切换到开发模式，直接打开对象。'))
    else t.messages.push(reply(r.kind==='flow'?'「'+r.name+'」用绝对偏差判断是否转人工复核。可以在开发模式中检查阈值和分支，讨论不会改动配置。':'可以打开「'+r.name+'」的草稿，核对'+labels[r.kind]+'配置。讨论期间保留原内容。',{target:r.id,request:text}))
  }else{
    const createKind=kinds.find(k=>nouns[k].test(text))
    if(/试跑|测试|验证|样本/.test(text)&&sampleFrom(text)){
      useSample(text)
    }else if(/新建|创建|做一[个项]|开发一[个项]/.test(text)&&createKind){
      newObject(createKind,'',text.match(/[「“"](.+?)[」”"]/)?.[1]||'')
    }else if(/试跑|测试|联调/.test(text)&&target.value&&!fromText(target.value,text)){
      tryNow()
    }else {
      if(!target.value&&guessed&&!refs.includes(guessed))select(guessed,'design',false)
      const named=guessed&&text.includes(get(guessed).name)
      const conflicting=guessed&&target.value&&guessed!==target.value.id&&
        (named||(get(guessed).kind!==target.value.kind&&!/^(补充|追加|添加)/.test(text)))
      if(conflicting&&(named||!refs.includes(guessed))&&!/引用|对照|兼容/.test(text)){
        t.messages.push(reply('你提到了「'+get(guessed).name+'」。当前编辑的是「'+target.value.name+'」，切换后再确认修改。',{target:guessed,request:text}))
      }else if(refs.length&&/引用|依赖|对照|关联|兼容|检查/.test(text)){
        const old=refs.map(get).find(r=>r?.kind==='tool'&&r.key!=='deviationMm')
        t.messages.push(reply(old?'「'+old.name+'」返回 '+old.key+'，送审流程需要 deviationMm。可以打开工具检查字段。':'已引用 '+refs.map(id=>get(id).name).join('、')+'。引用只用于本轮讨论，试跑组合可在「关联对象」中调整。',{target:old?.id||t.target}))
      }else t.messages.push(proposeOrOpen(text,target.value))
    }
  }
  scroll()
}
function keydown(e){
  if(e.isComposing)return
  if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}
  if(e.key==='@'&&dev.value){e.preventDefault();picker('attach')}
}
function applied(m){return m.done||m.discarded}
function stale(p){return stamp(get(p.target))!==p.basis}
function accept(m){
  const p=m.patch
  if(!dev.value||applied(m)||stale(p)||p.target!==target.value?.id)return
  get(p.target)[p.key]=p.next;m.done=true
  select(p.target)
  if(inSet(target.value))tryNow()
  else toast('已采纳到草稿')
}
function tryNow(){
  const t=current.value
  select(t.target,'run')
  if(!inSet(target.value)){
    solo.value={basis:stamp(target.value),num:selected.value,...unit(target.value,examples[selected.value])}
    return
  }
  t.report=evaluate(pool.value,t.links,cards.value)
  t.active=Math.max(0,report.value.cases.findIndex(r=>!r.pass))
}
function save(){
  if(!freshReport.value||score.value!==cards.value.length||saved.value)return
  const rec={...clone(report.value),n:records.value.length+1,thread:current.value.title||'新会话'}
  records.value.unshift(rec)
  current.value.messages.push(reply('已保存验证记录',{record:rec.n}))
  scroll();toast('已保存验证记录')
}
function viewRecord(n){snapshot.value=records.value.find(r=>r.n===n);show('record')}
function download(){
  const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot.value,null,2)],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download='送审模拟验证-'+snapshot.value.n+'.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function remove(id){candidate.value=id;show('remove')}
function erase(){
  const index=threads.value.findIndex(t=>t.id===candidate.value)
  if(index<0)return
  threads.value.splice(index,1)
  if(!threads.value.length)createChat()
  else if(candidate.value===current.value.id||candidate.value===id.value)switchTo(threads.value[0])
  close()
}
function resetDraft(){Object.assign(target.value,clone(base(target.value)));close();toast('当前草稿已还原，历史验证记录保留。')}
const title=computed(()=>({sample:'把这句话变成测试样本',create:'新建对象',drafts:'我的草稿',select:'选择编辑对象',attach:'引用到本轮消息',swap:'为送审样例选择'+labels[swapping.value],remove:'删除会话',reset:'还原草稿',record:'送审验证记录',archives:'验证记录'})[popup.value])
watch(()=>current.value.tab,()=>{if(scrollBox.value)scrollBox.value.scrollTop=0})
</script>
<template>
  <div class="frame" :class="{expanded:large&&pane}">
    <button v-if="nav&&narrow" class="scrim" aria-label="收起侧栏" @click="nav=false"></button>
    <aside class="side" v-if="nav">
      <div class="brand"><PlatformMark logo=""/><b>企业 AI 应用中台</b><button class="round hideMenu" aria-label="收起导航" @click="nav=false"><PanelLeft/></button></div>
      <button class="newchat" @click="createChat"><SquarePen/>新会话</button>
      <template v-if="developer">
        <button class="menuitem" @click="show('drafts')"><FilePenLine/>我的草稿<small v-if="draftCount">{{draftCount}}</small></button>
        <button class="menuitem" @click="show('archives')"><NotebookTabs/>验证记录<small v-if="records.length">{{records.length}}</small></button>
        <h4>工作台</h4>
        <button class="menuitem" disabled><component :is="resourceIcons.工作台"/>FDE 工作台<small>预留</small></button>
      </template>
      <h4>最近会话</h4>
      <div class="threads">
        <div v-for="t in threads" :key="t.id" class="thread" :class="{active:id===t.id}">
          <button @click="switchTo(t)"><component :is="t.mode==='dev'?CodeXml:MessageSquare"/><span>{{t.title||'新会话'}}</span></button>
          <button class="round remove" :aria-label="'删除'+(t.title||'新会话')" @click="remove(t.id)"><Trash2/></button>
        </div>
      </div>
      <div class="account">
        <span class="avatar">{{developer?'林':'周'}}</span>
        <div><b>{{developer?'林知远':'周可欣'}}</b><small>{{developer?'开发人员':'业务人员'}}</small></div><ChevronDown/>
        <select aria-label="切换演示身份" v-model="developer" @change="changeRole"><option :value="true">林知远 · 开发人员</option><option :value="false">周可欣 · 业务人员</option></select>
      </div>
    </aside>
    <section class="conversation" :class="{alone:!pane}">
      <header class="chathead">
        <button class="round" aria-label="切换导航" @click="nav=!nav"><PanelLeft/></button>
        <h1>{{current.title||'新会话'}}</h1>
        <button v-if="dev&&target&&!pane" class="subtle" @click="select(target.id,current.tab)"><PanelRight/>编辑区</button>
        <small v-else class="demo">交互演示</small>
      </header>
      <div class="timeline" ref="timeline">
        <div class="column" v-if="current.messages.length">
          <div class="marker"><span/>本次会话<span/></div>
          <article v-for="(m,i) in current.messages" :key="i" :class="m.mine?'user':'answer'">
            <template v-if="m.mine">
              <small v-if="m.focus||m.refs?.length" class="caption">{{m.focus?'编辑 · '+get(m.focus).name:''}} {{m.refs?.map(id=>'@'+get(id).name).join(' ')}}</small>
              <p>{{m.text}}</p>
              <button class="useSample" v-if="developer&&sampleFrom(m.text)" @click="useSample(m.text)"><SlidersHorizontal/>转为测试样本</button>
            </template>
            <template v-else>
              <div class="bot"><Sparkles/></div>
              <div class="response">
                <p>{{m.text}}</p>
                <button v-if="m.origin&&developer" class="trail" @click="select(current.links.flow,'links')"><GitBranch/>查看涉及的 5 个对象<ChevronRight/></button>
                <button v-if="m.record" class="trail" @click="viewRecord(m.record)"><CopyCheck/>送审样例 · #{{m.record}}<ChevronRight/></button>
                <button v-if="m.pick" class="trail" @click="picker()"><Plus/>打开对象</button>
                <button v-if="m.target" class="trail" @click="turn(m)">
                  <component :is="icons[get(m.target).kind]"/>{{!dev?'转入开发':m.target===target?.id?'打开编辑区':'打开'+get(m.target).name}}<ArrowRight/>
                </button>
                <button v-if="m.hint&&dev" class="tip" @click="current.input=m.hint;messageText.focus()">{{m.hint}} <CornerDownRight/></button>
                <div class="patch" v-if="m.patch">
                  <div class="row">
                    <button class="objectLink" @click="select(m.patch.target)"><component :is="icons[get(m.patch.target).kind]"/>{{get(m.patch.target).name}}</button>
                    <small>{{m.done?'已采纳':m.discarded?'已忽略':stale(m.patch)?'已过期':'待确认'}}</small>
                  </div>
                  <div class="delta"><small>{{m.patch.label}}</small><div><del>{{display(m.patch.key,m.patch.old)}}</del><ArrowRight/><ins>{{display(m.patch.key,m.patch.next)}}</ins></div></div>
                  <div class="patchActions" v-if="!applied(m)">
                    <template v-if="stale(m.patch)"><small>内容已变，请重新核对。</small><button class="link" @click="select(m.patch.target)">查看草稿</button></template>
                    <button v-else-if="!dev||target?.id!==m.patch.target" class="link" @click="select(m.patch.target)">转到对应草稿 <ArrowRight/></button>
                    <template v-else>
                      <button class="primary" @click="accept(m)"><Check/>{{inSet(target)?'采纳并试跑':'采纳到草稿'}}</button>
                      <button class="link muted" @click="m.discarded=true">忽略</button>
                    </template>
                  </div>
                  <div v-else-if="m.done" class="saved"><CheckCircle2/>已写入草稿 · 原件未变</div>
                </div>
              </div>
            </template>
          </article>
        </div>
        <div v-else class="welcome column">
          <div class="heroIcon"><component :is="dev?CodeXml:Sparkles"/></div>
          <h2>{{dev?(target?'想怎么改「'+target.name+'」？':'从哪个对象开始？'):'今天想讨论什么？'}}</h2>
          <p>{{dev?'可以直接动手，也可以先描述目标。':'先聊聊你的需求或遇到的问题。'}}</p>
          <div v-if="dev" class="allKinds">
            <button v-for="k in kinds" :class="k" @click="newObject(k)" :key="k"><component :is="icons[k]"/>{{labels[k]}}</button>
          </div>
          <button v-if="dev" class="link" @click="picker()">打开已有对象 <ArrowRight/></button>
          <button v-else class="tip" @click="current.input='工艺卡偏差超过 0.20 mm，送审流程该怎么调整？';messageText.focus()">工艺卡送审条件怎么调整？ <CornerDownRight/></button>
        </div>
      </div>
      <div class="bottom column">
        <div class="compose" :class="{dev}">
          <div class="pins" v-if="dev&&(current.refs.length||target)">
            <button v-if="target" class="target" title="切换编辑对象" @click="picker()"><component :is="icons[target.kind]"/>编辑 · {{target.name}}<ChevronDown/></button>
            <button class="reference" v-for="r in current.refs" :key="r" @click="current.refs=current.refs.filter(x=>x!==r)">@{{get(r).name}}<X/></button>
          </div>
          <textarea ref="messageText" v-model="current.input" aria-label="消息" rows="2" @keydown="keydown"
            :placeholder="dev?(target?'描述改动，输入 @ 引用其他对象…':'试试「新建一个技能」，或直接选对象…'):'输入消息…'"></textarea>
          <div class="actions">
            <FilterTabs v-if="developer" :model-value="current.mode" @update:model-value="changeMode" label="对话模式" :options="modes"/>
            <span v-else>通用助理</span>
            <template v-if="dev">
              <button class="round" aria-label="引用对象" title="引用其他对象" @click="picker('attach')"><AtSign/></button>
              <button class="round add" aria-label="新建对象" title="新建对象" @click="newObject()"><Plus/><span v-if="!target">新建对象</span></button>
            </template>
            <button class="send" :disabled="!current.input.trim()" aria-label="发送" @click="send"><ArrowUp/></button>
          </div>
        </div>
        <div class="context"><component :is="icons.assistant"/>通用助理<span>·</span><Folder/>默认工作目录<small>本地模拟</small></div>
      </div>
    </section>
    <section class="inspector" v-if="pane">
      <header class="panelTitle">
        <button v-if="current.prior.length" class="round" aria-label="上一对象" @click="previous"><ArrowLeft/></button>
        <button class="objectName" @click="picker()">
          <span :class="['symbol',target.kind]"><component :is="icons[target.kind]"/></span>
          <span><b>{{target.name}} <ChevronDown/></b><small>{{target.type||labels[target.kind]}} · {{changed(target)?'个人草稿':'原件未改动'}}</small></span>
        </button>
        <button class="round zoom" v-if="!narrow" @click="large=!large" :aria-label="large?'还原编辑区':'放大编辑区'"><component :is="large?Minimize2:Maximize2"/></button>
        <button class="round" @click="closePanel" aria-label="收起编辑区"><X/></button>
      </header>
      <div class="panelTools">
        <FilterTabs v-model="current.tab" label="编辑区视图" :options="tabs"/>
        <button class="outline" v-if="inSet(target)||canJoin(target)" @click="tryNow"><Play/>{{inSet(target)?'联调':'单测'}}</button>
      </div>
      <div class="workArea" ref="scrollBox">
        <template v-if="current.tab==='design'">
          <div v-if="target.kind==='flow'" class="diagram">
            <div class="graph">
              <button class="node source" @click="select(current.links.tool)">
                <span class="symbol tool"><component :is="icons.tool"/></span>
                <span><small>读取校核结果</small><b>{{graph.tool.name}}</b></span><ExternalLink/>
              </button>
              <div class="wire"><code>deviationMm</code></div>
              <div class="node rule">
                <div class="ruleTitle"><GitBranch/>偏差是否超限</div>
                <label>绝对偏差　&gt;<span class="measure"><input aria-label="复核阈值（mm）" type="number" min="0" max="1000" step=".01"
                  :value="target.limit==null?'':Number(target.limit).toFixed(2)"
                  @change="target.limit=$event.target.validity.valid && Number.isFinite($event.target.valueAsNumber) ? $event.target.valueAsNumber : null" /> mm</span></label>
              </div>
              <div class="fork"><i></i><span>是</span><span>否</span></div>
              <div class="leaves">
                <div class="node"><UserRoundCheck/>人工复核</div>
                <div class="node"><FileCheck2/>提交审批</div>
              </div>
            </div>
            <div class="hint"><CircleAlert/>缺少实测值时，在校核前退回补录。</div>
          </div>
          <div v-else class="inset">
            <h3>{{target.kind==='assistant'?'助理配置':target.kind==='skill'?'技能正文':target.kind==='tool'?'工具定义':'插件入口'}}</h3>
            <ObjectEditor :key="target.id" :item="target"/>
          </div>
          <p v-if="issue(target)" class="warning">{{issue(target)}}</p>
          <div class="inset related" v-if="inSet(target)">
            <div class="row"><h3>{{target.kind==='assistant'?'正在使用':'送审样例'}}</h3><button class="link" @click="current.tab='links'">查看关联 <ChevronRight/></button></div>
            <button class="rel" v-for="k in (target.kind==='assistant'?['skill','tool','flow']:['assistant'])" :key="k" @click="select(current.links[k])">
              <span :class="['symbol',k]"><component :is="icons[k]"/></span>{{graph[k].name}}<small>{{labels[k]}}</small><ChevronRight/>
            </button>
          </div>
          <div v-else class="inset">
            <button v-if="canJoin(target)" class="outline" @click="current.tab='links'"><Network/>加入送审样例</button>
            <button v-else class="outline" @click="current.tab='run'"><Play/>预览扩展入口</button>
          </div>
        </template>
        <div v-else-if="current.tab==='links'" class="inset relations">
          <h2>工艺卡送审</h2>
          <p>工作台发起请求，助理按技能说明，调用工具和工作流。本次搭配只用于这场会话的试跑。</p>
          <div class="callout" v-if="!inSet(target)">
            <template v-if="canJoin(target)">本次试跑要用「{{target.name}}」替换「{{graph[target.kind].name}}」吗？<button class="outline" @click="join(target)">替换并打开</button></template>
            <template v-else>当前插件可以在「试跑」里独立预览。此处展示工作台发起的送审样例。</template>
          </div>
          <div v-for="k in path" :key="k" :class="['branch',k,{chosen:target.id===graph[k].id}]">
            <button @click="select(graph[k].id)"><span class="symbol"><component :is="icons[k]"/></span><span><small>{{({plugin:'工作台 · 提供入口',assistant:'助理 · 组织调用',skill:'技能 · 检查必填项',tool:'工具 · 计算偏差',flow:'工作流 · 决定去向'})[k]}}</small><b>{{graph[k].name}}</b></span></button>
            <button class="link" :aria-label="'换用'+labels[k]" @click="picker('swap',k)">换用</button>
          </div>
        </div>
        <div v-else class="inset checks">
          <ExtensionTrial v-if="!canJoin(target)" :key="target.id" :item="target"/>
          <template v-else-if="!inSet(target)">
            <h2>独立测试</h2>
            <label class="field">输入样本<select v-model="selected"><option v-for="(e,i) in examples" :value="i" :key="e.id">{{e.title}} · {{e.part}}</option></select></label>
            <div class="callout">目标 10.00 mm　实测 {{examples[selected].value??'缺失'}}</div>
            <button class="primary" @click="tryNow">运行单测</button>
            <p class="result" v-if="soloCurrent">{{solo.msg}}</p>
            <button class="link" @click="current.tab='links'">在送审样例中试用 <ArrowRight/></button>
          </template>
          <template v-else-if="freshReport">
            <div class="score"><component :is="score===cards.length?CheckCircle2:CircleAlert" :class="score===cards.length?'positive':'negative'"/><h2>{{score}} / {{cards.length}} 通过</h2><small>工艺卡送审</small></div>
            <div class="samples">
              <button v-for="(s,i) in report.cases" :class="{chosen:current.active===i}" :key="i" @click="current.active=i">
                <component :is="s.pass?CheckCircle2:CircleAlert" :class="s.pass?'positive':'negative'"/> {{cards[i].title}}
                <span>{{s.d===null?'缺值':s.d.toFixed(2)+' mm'}}</span><b>{{s.end}}</b>
              </button>
            </div>
            <div class="row"><h3>{{cards[current.active].title}} · {{cards[current.active].part}}</h3><small>预期{{cards[current.active].expected}}</small></div>
            <div v-if="current.active===4" class="callout">“{{current.custom.source}}” <button class="link" @click="dropSample">移除对话样本</button></div>
            <div class="steps"><button class="step" v-for="s in outcome.steps" :key="s.key" @click="select(graph[s.key].id)">
              <component :is="icons[s.key]"/><span><b>{{graph[s.key].name}}</b><small>{{s.value}}</small></span><ChevronRight/>
            </button></div>
            <button v-if="score<cards.length" class="primary" @click="select(graph[report.cases.find(s=>!s.pass).kind].id)">查看失败对象 <ArrowRight/></button>
            <button v-else-if="!saved" class="primary" @click="save"><CopyCheck/>保存验证记录</button>
            <button v-else class="link" @click="viewRecord(records.find(r=>r.basis===report.basis).n)"><CheckCircle2/>已保存验证记录</button>
            <p>仅模拟字段和分支，未调用模型或业务系统。</p>
          </template>
          <template v-else>
            <h2>{{report?'草稿或搭配已改变':'用 '+cards.length+' 张工艺卡试跑'}}</h2>
            <p>同时检查超限、正常、临界值和缺值。不会提交真实审批。</p>
            <button class="primary" @click="tryNow"><Play/>运行联调</button>
          </template>
        </div>
      </div>
      <div class="panelFoot">
        <small><CheckCircle2/>{{changed(target)?'草稿暂存于本次演示':'手动编辑将保留为草稿'}}</small>
        <button v-if="changed(target)&&base(target)" class="link" @click="show('reset')"><Undo2/>还原</button>
        <button v-if="narrow||large" class="link" @click="closePanel">回到对话</button>
      </div>
    </section>
  </div>
  <dialog ref="dialog" @click.self="close" @cancel="close" aria-labelledby="pop-title">
    <div class="modal">
      <div class="row"><h2 id="pop-title">{{title}}</h2><button class="round" aria-label="关闭弹窗" @click="close"><X/></button></div>
      <template v-if="['select','attach','swap'].includes(popup)">
        <p>{{popup==='attach'?'可多次引用。引用用于这条消息，不改变编辑目标。':swapping?'只替换当前会话的搭配，原件和其他草稿都会保留。':'每次只编辑一个对象。切换目标会保留之前的草稿。'}}</p>
        <label class="search"><Search/><input autofocus type="search" v-model="query" aria-label="搜索对象" placeholder="搜索名称或类型"/></label>
        <FilterTabs v-if="!swapping" v-model="category" label="对象类型" :options="[{label:'全部',value:''},...kinds.map(k=>({label:labels[k],value:k}))]"/>
        <div class="pickList">
          <button v-for="r in options" :key="r.id" class="rel" @click="choose(r)" :disabled="popup==='attach'&&(target?.id===r.id||current.refs.includes(r.id))">
            <span :class="['symbol',r.kind]"><component :is="icons[r.kind]"/></span>{{r.name}}<small>{{r.type||labels[r.kind]}}</small><ChevronRight/>
          </button>
          <p v-if="!options.length">没有符合条件的对象</p>
        </div>
        <button v-if="popup!=='attach'" class="outline" @click="newObject(category||'skill',swapping,query)"><Plus/>{{swapping?'新建并换用':'新建对象'}}</button>
      </template>
      <form v-if="popup==='create'" @submit.prevent="create">
        <div class="types" v-if="!swapping"><button type="button" v-for="k in kinds" class="type" :class="[k,{selected:k===newType}]" :key="k" @click="newType=k">
          <span class="symbol"><component :is="icons[k]"/></span><span><b>{{labels[k]}}</b><small>{{explanations[k]}}</small></span><Check v-if="k===newType"/>
        </button></div>
        <label v-if="newType==='plugin'&&!swapping" class="field">插件类型<select v-model="subtype"><option v-for="s in newTypes" :key="s">{{s}}</option></select></label>
        <label class="field">{{labels[newType]}}名称<input autofocus aria-label="对象名称" v-model="name" maxlength="30" placeholder="输入名称"/></label>
        <p v-if="nameError" class="negative">已有同名对象</p>
        <p v-else>从{{newType==='plugin'?subtype:'工艺卡'}}样例创建个人草稿。{{swapping?'并在本会话送审样例中换用。':''}}</p>
        <button class="primary" :disabled="!!nameError||!name.trim()">创建草稿</button>
      </form>
      <form v-if="popup==='sample'" @submit.prevent="saveSample">
        <div class="callout">“{{check.source}}”</div>
        <label class="field">绝对偏差（mm）<input type="number" min="0" max="1000" step="0.01" v-model.number="check.delta" required/></label>
        <label class="field">预期去向<select v-model="check.expected"><option>人工复核</option><option>提交审批</option></select></label>
        <p>保留四张标准工艺卡，{{current.custom?'替换这场会话上次添加的样本':'加入一张本会话专用的样本'}}。将在开发模式中试跑「{{graph.flow.name}}」，不改动对象。</p>
        <button class="primary" :disabled="!validDelta">确认样本并试跑</button>
      </form>
      <template v-if="popup==='drafts'">
        <p>同一对象的草稿可在不同会话接续。刷新恢复样例。</p>
        <button v-for="r in drafts" :key="r.id" class="rel" @click="select(r.id)">
          <span :class="['symbol',r.kind]"><component :is="icons[r.kind]"/></span>{{r.name}}<small>{{labels[r.kind]}}</small><ChevronRight/>
        </button>
        <p v-if="!drafts.length">还没有修改过的对象。</p>
        <div class="row"><button class="outline" @click="picker()">打开已有对象</button><button class="primary" @click="newObject()"><Plus/>新建对象</button></div>
      </template>
      <template v-if="popup==='archives'">
        <p>这里保留验证时的样本结果和对象快照，后续编辑不会改写记录。</p>
        <button v-for="rec in records" :key="rec.n" class="rel" @click="viewRecord(rec.n)">#{{rec.n}}　{{rec.thread}}<small>{{rec.cases.length}} / {{rec.cases.length}} 通过</small><ChevronRight/></button>
        <p v-if="!records.length">还没有记录。试跑通过后可在结果页保存。</p>
      </template>
      <template v-if="popup==='record'">
        <p>#{{snapshot.n}} · {{snapshot.thread}}　模拟验证</p>
        <div class="record" v-for="(r,i) in snapshot.cases" :key="i"><CheckCircle2/>{{snapshot.cards[i].title}} · {{r.end}}<small>{{r.why}}</small></div>
        <details><summary>查看当时的 5 个对象</summary>
          <p v-for="r in snapshot.graph" :key="r.id"><b>{{r.name}}</b>　{{r.kind==='flow'?display('limit',r.limit):[r.key,r.text].filter(Boolean).join(' · ')}}</p>
        </details>
        <button class="outline" @click="download"><Download/>导出验证记录</button>
      </template>
      <template v-if="popup==='remove'">
        <p>确认删除这段演示会话？对象草稿和已保存的验证记录会保留。</p>
        <div class="row"><button class="outline" @click="close">取消</button><button class="primary danger" @click="erase">确认删除</button></div>
      </template>
      <template v-if="popup==='reset'">
        <p>还原「{{target.name}}」将移除这份共享于各会话的个人草稿，已保存的验证记录保留。</p>
        <div class="row"><button class="outline" @click="close">取消</button><button class="primary" @click="resetDraft">确认还原</button></div>
      </template>
    </div>
  </dialog>
  <div v-if="snackbar" class="toast" role="status">{{snackbar}}</div>
</template>
