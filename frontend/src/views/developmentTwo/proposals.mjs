import { seed, object, fields, issue } from './scenario.mjs'
import { normalizeNumbers } from './numbers.mjs'
export const promptExamples = {
  flow:'把复核阈值改成 0.20 mm', skill:'补充：缺少批次号时提醒补录。', assistant:'补充：先说明依据，再给出结论。',
  tool:'把输出字段改为 deviationMm', plugin:'把操作名称改为「检查工艺卡」'
}
export function fresh(kind,id,name,type) {
  const item=object(kind,id,name,kind==='plugin'?type:null)
  if(kind==='plugin'&&type!=='工作台'){
    const template=seed.find(x=>x.type===type) || {key:'partId',text:'查询物料'}
    item.key=template.key; item.text=template.text
  }
  return item
}
export const display = (k,v)=> k==='limit'&&Number.isFinite(v)?v.toFixed(2)+' mm':String(v??'未设定')
export const stamp = value=>JSON.stringify(value)
export function proposal(r,key,next,check = issue) {
  if(next===r[key]||check({...r,[key]:next}))return null
  return {target:r.id,key,old:r[key],next,basis:stamp(r),
    label:key==='key'?(r.kind==='tool'?'输出字段':'输入字段'):fields[r.kind]}
}
export function fromText(r,text,check = issue){
  // 支持少量明确改动的演示语法。不会把提问直接写入对象。
  if(!r || /[?？]$|不要改|先别改|请勿改/.test(text))return null
  const request=/调|设|改|换|补充|新增|添加|追加|超过|大于|变成|更新|改写/
  if(!request.test(text))return null
  if(r.kind==='flow'){
    const nums=normalizeNumbers(text.replace(r.name,'')).match(/-?\d*\.?\d+/g)
    if(nums?.length!==1||/小于|不超过|大于等于|以上|≥/.test(text))return null
    return proposal(r,'limit',Number(nums[0]),check)
  }
  const change=text.match(/(?:改为|改成|调整为|替换为|换成|设为|补充|追加|添加)[\s:：]*[「“"]?(.+?)[」”"]?$/)
  if(!change)return null
  const value=change[1].trim()
  if(/字段/.test(text)&&['tool','plugin'].includes(r.kind))return proposal(r,'key',value.replace(/[。.]$/,''),check)
  return proposal(r,'text',/补充|追加|添加/.test(text)?r.text+'\n'+value:value,check)
}
