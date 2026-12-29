import { seed, original, labels, fields, clone, issue, path, examples, unit, run, object } from '../development-studio/scenario.mjs'
export { seed, original, labels, fields, clone, issue, path, examples, unit, run, object }
export const nouns = {
  skill:/技能|规范|skill/i, tool:/工具|参数校核|字段/, flow:/流程|送审|审批|阈值|工作流|分支/,
  assistant:/助理|人格|助手/, plugin:/插件|批注|扩展|工作台/
}
import { proposal, stamp } from '../../frontend/src/views/developmentTwo/proposals.mjs'
export { proposal, stamp }
export { fresh, promptExamples, display, fromText } from '../../frontend/src/views/developmentTwo/proposals.mjs'
export const newTypes = ['工作台','会话扩展','资源扩展','连接器']
export function chat(id,title,target='',messages=[]) {
  return {id,title,target,messages,mode:target?'dev':'talk',tab:'design',open:!!target,
    refs:[],input:'',custom:null,links:{...original},report:null,active:0,prior:[]}
}
export function guess(text,items,links) {
  const named=items.filter(r=>text.includes(r.name)).sort((a,b)=>b.name.length-a.name.length)[0]
  if(named)return named.id
  if(/批注|会话扩展/.test(text))return 'cad'
  if(/知识引擎|资源扩展/.test(text))return 'knowledge'
  const k=Object.keys(nouns).find(k=>nouns[k].test(text))
  return links[k]
}
export const who = (text,extra={})=>({mine:true,text,...extra})
export const reply = (text,extra={})=>({text,...extra})
export function history() {
  const flow=seed.find(r=>r.id==='review')
  return [
    chat('a','调整工艺卡送审规则','review',[
      who('工艺卡 A 偏差 0.28 mm，为什么直接进了审批？'),
      reply('偏差计算正确。送审流程把复核阈值设成了 0.30 mm，工艺卡 A 没有达到复核条件。',{origin:true}),
      who('把阈值改成 0.20 mm，刚好等于时照常审批。'),
      reply('只需修改工作流中的一个条件。工具、技能和助理都可以沿用。',{patch:proposal(flow,'limit',.20)})
    ]),
    chat('b','图纸批注入口','cad',[who('没选图纸的时候会怎样？'),reply('批注依赖当前会话选中的图纸。可以在试跑里取消选择，检查入口提示。',{target:'cad'})]),
    chat('c','检查旧版工具的输出','inch',[who('这个工具能给送审流程用吗？'),reply('旧版偏差计算返回 offset，送审流程读取 deviationMm。可先将工具放入送审样例，检查实际调用。',{target:'inch'})]),
    chat('d','整理工艺规范','',[who('怎样把岗位经验整理成可复用的技能？'),reply('先列出适用条件、需要读取的数据和例外处理。可以从工序编制规范开始。',{target:'rules'})])
  ]
}
export function sampleFrom(text){
  const num=text.match(/(\d+(?:\.\d+)?)\s*(?:mm|毫米)/i)
  if(!num||!/(?:偏差|阈值|复核|送审|审批|工艺卡)/.test(text))return null
  const delta=Number(num[1])
  if(!Number.isFinite(delta)||delta>1000)return null
  const expected=/应.{0,4}复核|转人工/.test(text)?'人工复核':
    /应.{0,4}审批|照常审批/.test(text)?'提交审批':delta>.20?'人工复核':'提交审批'
  return {delta,expected,source:text}
}
export function evaluate(pool,links,cards=examples) {
  const graph=Object.fromEntries(path.map(k=>[k,pool.find(r=>r.id===links[k])]))
  return {basis:stamp([graph,cards]),graph:clone(graph),cards:clone(cards),cases:cards.map(card=>run(graph,card))}
}
