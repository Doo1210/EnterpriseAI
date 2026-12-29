import {seed, clone, run, issue, examples, original} from './scenario.mjs'
import {fresh,fromText} from './proposals.mjs'
export {clone,issue,examples,original,fromText}
export const order=['assistant','skill','tool','flow','plugin']
export const types={assistant:'助理',skill:'技能',tool:'工具',flow:'工作流',plugin:'dsh 插件'}
export const abilityKinds = ['skill','tool','flow']
export const sections = { skill:'skills', tool:'tools', flow:'extension:workflow' }
export const starter=clone(seed).map(item => {
  const configured = withSettings(item)
  if (item.kind === 'assistant') {
    for (const kind of abilityKinds) configured[kind+'Ids'] = [original[kind]]
  }
  return configured
})
// 补齐新增的可选字段，兼容早期导出的项目。每个对象独享数组。
export function editorDefaults(kind) {
  switch(kind) {
    case 'assistant': return { description:'', icon:'bot', skillIds:[], toolIds:[], flowIds:[], resourceIds:[], plannedToolIds:[], disabledCapabilityIds:[],
      disabledBuiltinToolIds:[], disabledExtensionToolIds:[] }
    case 'skill': return { description:'', trigger:'', example:'', libraryToolId:'' }
    case 'tool': return { description:'', inputType:'any', required:true, example:'' }
    case 'plugin': return { description:'', example:'' }
    case 'flow': return { operator:'gt', mapping:'auto', libraryToolId:'' }
  }
}
export function withSettings(r){
  const fields = editorDefaults(r.kind)
  if (r.kind === 'skill') Object.assign(fields, { trigger:'工艺卡，工序，送审', example:'请核对这张工艺卡' })
  if (r.kind === 'tool') Object.assign(fields, { inputType:'number', example:'10.28' })
  return { ...fields, ...r }
}
export const create=(kind,id,name,type)=>withSettings(fresh(kind,id,name,type))
export const hash=value=>JSON.stringify(value)
export const assemble=(pool,refs)=>Object.fromEntries(order.map(k=>[k,pool.find(o=>o.id===refs[k])]))
export function validate(g){
  const errors=[]
  for(const k of order){
    const o=g[k]
    if(!o){errors.push({kind:k,text:'缺少'+types[k]});continue}
    const error=issue(o)
    if(error)errors.push({kind:k,text:error})
    else if(k==='tool'&&o.key!=='deviationMm')errors.push({kind:k,text:'校核工具返回 '+o.key+'，送审流程要求 deviationMm'})
    else if(k==='plugin'&&(o.type!=='工作台'||o.key!=='cardId'))errors.push({kind:k,text:'工艺编制工作台应传入 cardId'})
    else if(k==='assistant'){
      for(const key of abilityKinds) {
        if (g[key] && !o[key+'Ids'].includes(g[key].id)) {
          errors.push({kind:'assistant',section:sections[key],text:'请在助理中'+(key==='tool'?'开启':'添加')+types[key]+'「'+g[key].name+'」'})
        }
      }
    }
  }
  return errors
}
export function testSuite(graph){
  const errors=validate(graph)
  const cases=errors.length?[]:examples.map(s=>run(graph,s))
  return {stamp:hash(graph),errors,cases,hits:cases.filter(s=>s.pass).length}
}
