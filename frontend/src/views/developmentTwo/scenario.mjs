// 这里模拟工艺卡送审模板的一种调用关系。没有固定的平台对象依赖顺序。
export const types = ['assistant','skill','tool','flow','plugin']
export const path = ['plugin','assistant','skill','tool','flow']
export const labels = {assistant:'助理',skill:'技能',tool:'工具',flow:'工作流',plugin:'dsh 插件'}
export const verbs={plugin:'发起',assistant:'组织调用',skill:'提供规则',tool:'计算偏差',flow:'决定去向'}
export const fields={plugin:'操作名称',assistant:'人格',skill:'技能指令',tool:'工具说明',flow:'复核阈值'}
export const captions={plugin:'开发工作台、资源扩展、会话扩展或连接器',assistant:'安排助理如何使用业务资源',skill:'把岗位经验写成可复用的操作指令',tool:'定义一次输入和输出，验证调用结果',flow:'设计步骤、判断条件与业务分支'}
const defs={
  assistant:{text:'你是工艺编制助理。按工序编制规范核对工艺卡，调用参数校核工具。数据缺失时停止处理，返回缺项。'},
  plugin:{type:'工作台',key:'cardId',text:'校核并送审'},
  skill:{text:'读取目标值和实测值，统一使用毫米。\n检查工艺卡号和图纸版本，保留校核依据。\n缺少实测值时退回补录，不发起送审。'},
  flow:{limit:0.3},tool:{key:'deviationMm',text:'返回实测值与目标值之差的绝对值，单位为毫米。'}
}
export function object(kind,id,name,type,extra={}){
  return {id,name,kind,...defs[kind],...(type?{type}:{}),...extra}
}
export const seed=[
 object('plugin','board','工艺编制工作台'),object('assistant','guide','工艺编制助理'),
 object('skill','rules','工序编制规范'),object('tool','delta','工艺参数校核'),object('flow','review','工艺卡送审流程'),
 object('skill','newRules','精密件复核规范',null,{text:'核对零件批次和材料牌号。精密件按图纸要求逐项记录偏差，超出允许范围时附复核依据。'}),
 object('tool','inch','旧版偏差计算',null,{key:'offset',text:'按绝对值计算加工偏差，使用旧接口的 offset 字段。'}),
 object('flow','precise','精密件送审',null,{limit:0.20}),
 object('plugin','cad','图纸批注','会话扩展',{key:'drawingId',text:'标注图纸'}),
 object('plugin','knowledge','工艺知识引擎','资源扩展',{key:'libraryId',text:'检索规范'}),
 object('assistant','qa','工艺复核助理',null,{text:'逐项核查工艺公差，给出送审或退回的依据。'})
]
export const original=Object.fromEntries(seed.slice(0,5).map(o=>[o.kind,o.id]))
// 工作台是发起位置，其余三项是该助理在送审样例中的初始配置。
export const abilities=['skill','tool','flow']
export const configured={
  guide:{skill:'rules',tool:'delta',flow:'review'},
  qa:{skill:'newRules',tool:'delta',flow:'precise'}
}
export function composition(pool,current,assistant,profiles){
  const refs=profiles[assistant]
  const next={...current,assistant}
  for(const k of abilities){
    const id=refs?refs[k]:current[k]
    next[k]=pool.some(o=>o.kind===k&&o.id===id)?id:''
  }
  return next
}
export const examples=[
 {id:'A',title:'工艺卡 A',value:10.28,expected:'人工复核',part:'主轴套 · 车削'},
 {id:'B',title:'工艺卡 B',value:10.12,expected:'提交审批',part:'轴承座 · 铣削'},
 {id:'C',title:'工艺卡 C',value:10.20,expected:'提交审批',part:'端盖 · 镗孔'},
 {id:'D',title:'工艺卡 D',value:null,expected:'退回补录',part:'定位销 · 磨削'}
]
export const clone=v=>JSON.parse(JSON.stringify(v))
export const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
export function issue(item){
  if(item.kind==='flow')return (typeof item.limit!=='number'||!Number.isFinite(item.limit)||item.limit<0||item.limit>1000||Number(item.limit.toFixed(2))!==item.limit)?'请填写 0 到 1000 mm 之间的阈值，最多保留两位小数':''
  if(!item.text?.trim())return '请填写'+fields[item.kind]
  if(['tool','plugin'].includes(item.kind)&&!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(item.key))return '字段名称需以字母或下划线开头，只含英文、数字和下划线'
  return ''
}
export function run(set,card) {
  const d=card.value==null?null:Math.round(Math.abs(card.value-10)*100)/100
  const steps=[]
  const result=(end,kind,why,error=false)=>{
    const pass=!error&&end===card.expected
    return {end,kind,why,steps,pass,d}
  }
  const step=(key,value)=>steps.push({key,value})
  const block=(key,why)=>{step(key,why);return result('调用中止',key,why,true)}
  for(const key of path){
    const row=set[key]
    if(!row)return block(key,'缺少'+labels[key])
    if(issue(row))return block(key,issue(row))
    if(key==='plugin'){
      if(row.type!=='工作台'||row.key!=='cardId')return block(key,'工作台未传入 cardId')
      step(key,row.text+' · '+card.title)
    }
    if(key==='assistant')step(key,set.skill?'按「'+set.skill.name+'」校核':'未配置校核技能')
    if(key==='skill'){
      if(d===null){step(key,'缺少实测值，停止送审');return result('退回补录',key,'实测值缺失，未执行后续步骤')}
      step(key,'已检查必填项 · 单位 mm')
    }
    if(key==='tool'){
      if(row.key!=='deviationMm')return block(key,'工具返回 '+row.key+'，工作流需要 deviationMm')
      step(key,'deviationMm = '+d.toFixed(2))
    }
    if(key==='flow'){
      const high=d>row.limit
      const why=d.toFixed(2)+' mm '+(high?'＞':'≤')+' '+row.limit.toFixed(2)+' mm'
      step(key,why)
      return result(high?'人工复核':'提交审批',key,why)
    }
  }
}
export function unit(item,card){
  if(issue(item))return {pass:false,msg:issue(item)}
  const d=card.value===null?null:Math.round(Math.abs(card.value-10)*100)/100
  if(item.kind==='flow')return {pass:true,msg:d===null?'缺值，退回补录':d.toFixed(2)+' mm → '+(d>item.limit?'人工复核':'提交审批')}
  if(item.kind==='tool')return {pass:true,msg:d===null?'已拦截空值':item.key+' = '+d.toFixed(2)+' mm'}
  if(item.kind==='plugin')return {pass:true,msg:item.type+' · '+item.text+'，接收 '+item.key}
  return {pass:true,msg:'已读入 '+item.text.trim().length+' 字的'+fields[item.kind]+'，未调用模型。'}
}
