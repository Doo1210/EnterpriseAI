// 场景拆解、后续修改和试跑统一处理数值单位，消息原文保持不变。
const scales = { 千:1000, 万:10000, 亿:100000000 }
export function normalizeNumbers(text) {
  return text.normalize('NFKC')
    .replace(/(\d),(?=\d{3}(?:\D|$))/g, '$1')
    .replace(/(\d+(?:\.\d+)?)\s*([千万亿])(?!米|克|瓦)/g, (_, number, scale) => String(Number(number) * scales[scale]))
}
