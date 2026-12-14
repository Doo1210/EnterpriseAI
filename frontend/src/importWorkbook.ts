import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'

export interface ImportSheetRow {
  number: number
  cells: string[]
}

export const importWorkbookFileLimit = 2 * 1024 * 1024
const expandedLimit = 20 * 1024 * 1024
const rowLimit = 2000
const sheetNamespace = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const officeRelations = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const packageRelations = 'http://schemas.openxmlformats.org/package/2006/relationships'
const xmlDeclaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'

function xmlDocument(files: Record<string, Uint8Array>, path: string) {
  if (!Object.hasOwn(files, path)) throw new Error('Excel 工作簿缺少必要的内容。')
  const xml = strFromU8(files[path]!)
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)) throw new Error('Excel 工作簿包含无效内容。')
  const document = new DOMParser().parseFromString(xml, 'application/xml')
  if (document.getElementsByTagNameNS('*', 'parsererror').length) throw new Error('Excel 工作簿包含无效内容。')
  return document
}

function textRuns(node: Element) {
  return Array.from(node.getElementsByTagNameNS('*', 't'))
    .filter(text => text.parentElement?.localName !== 'rPh')
    .map(text => text.textContent ?? '').join('')
}

function columnIndex(reference: string | null, fallback: number) {
  if (!reference) return fallback
  const letters = /^[A-Z]{1,3}(?=\d+$)/.exec(reference)?.[0]
  if (!letters) throw new Error('Excel 工作簿包含无效的单元格地址。')
  return [...letters].reduce((index, letter) => index * 26 + letter.charCodeAt(0) - 64, 0) - 1
}

export async function readImportWorkbook(file: File, preserveWhitespaceColumn?: number): Promise<ImportSheetRow[]> {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('请选择 Excel（.xlsx）文件。')
  if (file.size > importWorkbookFileLimit) throw new Error('Excel 文件不能超过 2 MB。')
  const bytes = new Uint8Array(await file.arrayBuffer())
  let expandedBytes = 0
  let entryCount = 0
  const sizeError = new Error('Excel 文件解包后超过限制。')
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes, { filter: entry => {
      expandedBytes += Math.max(entry.size, entry.originalSize)
      if (++entryCount > 2000 || expandedBytes > expandedLimit) throw sizeError
      return /^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(entry.name)
    } })
  } catch (error) {
    if (error === sizeError) throw sizeError
    throw new Error('无法读取 Excel 文件，请检查文件是否完整。')
  }

  const workbook = xmlDocument(files, 'xl/workbook.xml')
  const firstSheet = workbook.getElementsByTagNameNS('*', 'sheet')[0]
  const sheetId = firstSheet?.getAttributeNS(officeRelations, 'id') ?? firstSheet?.getAttribute('r:id')
  const relationships = xmlDocument(files, 'xl/_rels/workbook.xml.rels')
  const relation = Array.from(relationships.getElementsByTagNameNS('*', 'Relationship')).find(item => item.getAttribute('Id') === sheetId)
  const target = relation?.getAttribute('Target') ?? ''
  const sheetPath = target.startsWith('/') ? target.slice(1) : 'xl/' + target
  if (!/^xl\/worksheets\/[^/]+\.xml$/.test(sheetPath) || relation?.getAttribute('TargetMode') === 'External') {
    throw new Error('Excel 工作簿的第一页须为普通工作表。')
  }
  const sheet = xmlDocument(files, sheetPath)
  const sharedStrings = Object.hasOwn(files, 'xl/sharedStrings.xml')
    ? Array.from(xmlDocument(files, 'xl/sharedStrings.xml').getElementsByTagNameNS('*', 'si'), textRuns) : []
  const rows: ImportSheetRow[] = []
  let nextRow = 1
  for (const row of Array.from(sheet.getElementsByTagNameNS('*', 'row'))) {
    const number = Number(row.getAttribute('r') ?? nextRow)
    if (!Number.isSafeInteger(number) || number < nextRow || number > 1_048_576) throw new Error('Excel 工作簿包含无效的行号。')
    nextRow = number + 1
    const cells: string[] = []
    let nextColumn = 0
    for (const cell of Array.from(row.children).filter(item => item.localName === 'c')) {
      const index = columnIndex(cell.getAttribute('r'), nextColumn)
      if (index < nextColumn || index > 16_383) throw new Error(`第 ${number} 行包含无效的列。`)
      nextColumn = index + 1
      if (cell.getElementsByTagNameNS('*', 'f').length) throw new Error(`第 ${number} 行含公式，请粘贴为值后重新上传。`)
      const kind = cell.getAttribute('t')
      const raw = cell.getElementsByTagNameNS('*', 'v')[0]?.textContent ?? ''
      if (kind === 'e') throw new Error(`第 ${number} 行含 Excel 错误值，请修正后重新上传。`)
      if (kind === 's' && !/^\d+$/.test(raw)) throw new Error(`第 ${number} 行含无法读取的文本。`)
      const value = kind === 'inlineStr' ? textRuns(cell) : kind === 's' ? sharedStrings[Number(raw)] : raw
      if (value === undefined) throw new Error(`第 ${number} 行含无法读取的文本。`)
      if (value.trim()) cells[index] = number > 1 && index === preserveWhitespaceColumn ? value : value.trim()
    }
    if (cells.length) rows.push({ number, cells })
    if (rows.length > rowLimit + 1) throw new Error('一次最多导入 2,000 行数据。')
  }
  if (rows.length < 2) throw new Error('工作表没有可预检的数据，请填写模板后重新上传。')
  return rows
}

function xmlText(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

export function createImportWorkbook(rows: readonly (readonly string[])[]) {
  const contentTypes = 'application/vnd.openxmlformats-officedocument.spreadsheetml.'
  const files: Record<string, string> = {
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${contentTypes}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${contentTypes}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${contentTypes}styles+xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="${packageRelations}"><Relationship Id="rId1" Type="${officeRelations}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${sheetNamespace}" xmlns:r="${officeRelations}"><sheets><sheet name="导入模板" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${packageRelations}"><Relationship Id="rId1" Type="${officeRelations}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${officeRelations}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<styleSheet xmlns="${sheetNamespace}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  }
  const sheetRows = rows.map((cells, rowIndex) => {
    const number = rowIndex + 1
    const columns = cells.map((value, index) => `<c r="${String.fromCharCode(65 + index)}${number}" s="1" t="inlineStr"><is><t xml:space="preserve">${xmlText(value)}</t></is></c>`).join('')
    return `<row r="${number}">${columns}</row>`
  })
  files['xl/worksheets/sheet1.xml'] = `<worksheet xmlns="${sheetNamespace}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="${rows[0]?.length ?? 1}" width="28" style="1" customWidth="1"/></cols><sheetData>${sheetRows.join('')}</sheetData></worksheet>`
  return zipSync(Object.fromEntries(Object.entries(files).map(([path, xml]) => [path, strToU8(xmlDeclaration + xml)])))
}
