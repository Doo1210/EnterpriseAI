import type { ImportSheetRow } from '@/importWorkbook'
import { passwordIssue } from '@/memberAccount'
import type { OrganizationDepartment } from '@/stores/organizationAdminData'
import type { User } from '@/stores/platform'

export type OrganizationImportKind = 'user' | 'department'

export const departmentImportHeaders = ['部门名称', '上级部门完整路径']
export const userImportHeaders = ['姓名', '登录名', '密码', '所属部门路径', '手机（可选）', '邮箱（可选）']
const previousUserImportHeaders = ['姓名', '登录名', '密码', '所属部门路径', '手机号', '邮箱']

interface PreviewRow {
  number: number
  name: string
  department: string
  action: 'create' | 'skip' | 'error'
  message?: string
}

interface DepartmentImportRow {
  name: string
  path: string
  parentPath: string
  parentId?: string
}

type UserImportRow = Pick<User, 'name' | 'loginName' | 'mobile' | 'email'> & { departmentPath: string; departmentId?: string }

export type OrganizationImportPlan = { rows: PreviewRow[] } & (
  { kind: 'department'; entries: DepartmentImportRow[] } |
  { kind: 'user'; entries: UserImportRow[]; newDepartments: DepartmentImportRow[] }
)

export function departmentPaths(departments: readonly OrganizationDepartment[]) {
  const byId = new Map(departments.map(department => [department.id, department]))
  const paths = new Map<string, string>()
  function pathFor(id: string, ancestors: Set<string>): string | undefined {
    const known = paths.get(id)
    if (known !== undefined) return known
    const department = byId.get(id)
    if (!department || ancestors.has(id)) return
    ancestors.add(id)
    const parentPath = department.parentId ? pathFor(department.parentId, ancestors) : ''
    ancestors.delete(id)
    if (parentPath === undefined) return
    const path = parentPath ? `${parentPath}/${department.name}` : department.name
    paths.set(id, path)
    return path
  }
  for (const department of departments) pathFor(department.id, new Set())
  return paths
}

function requireHeaders(sheet: readonly ImportSheetRow[], alternatives: readonly (readonly string[])[]) {
  const header = sheet[0]
  if (header?.number !== 1 || !alternatives.some(fields => header.cells.length === fields.length && fields.every((field, index) => field === header.cells[index]))) {
    throw new Error('表头与导入模板不一致，请在第一行保留模板列名和顺序。')
  }
  return sheet.slice(1)
}

function validDepartmentPath(path: string) {
  return !!path && !path.includes('\\') && path.split('/').every(part => !!part && part === part.trim())
}

function departmentNameIssue(name: string) {
  return !name || name.length > 50 || /[\/\\\x00-\x1f]/.test(name)
    ? '请填写有效的部门名称，最多 50 个字符，名称中不可包含斜杠。' : ''
}

export function planDepartmentImport(sheet: readonly ImportSheetRow[], departments: readonly OrganizationDepartment[]): OrganizationImportPlan {
  const data = requireHeaders(sheet, [departmentImportHeaders, ['Department Name', 'Parent Department Path'], ['department_name', 'parent_path']])
  const knownPaths = new Map([...departmentPaths(departments)].map(([id, path]) => [path, id]))
  const names = new Set(departments.map(department => department.name))
  const seenPaths = new Set<string>()
  const entries: DepartmentImportRow[] = []
  const rows: PreviewRow[] = []
  const pending = data.map(({ number, cells }) => {
    const [name = '', parentPath = ''] = cells
    return { number, name, parentPath, path: `${parentPath}/${name}`, extra: cells.length > departmentImportHeaders.length }
  }).sort((left, right) => left.path.split('/').length - right.path.split('/').length || left.number - right.number)

  for (const { number, name, parentPath, path, extra } of pending) {
    const result = { number, name, department: parentPath }
    const nameIssue = departmentNameIssue(name)
    let message = ''
    if (extra) message = '存在模板之外的列。'
    else if (nameIssue) message = nameIssue
    else if (!validDepartmentPath(parentPath)) message = '请填写有效的上级部门完整路径，用 / 分隔。'
    else if (path.split('/').length > 20) message = '部门路径不能超过 20 层。'
    else if (seenPaths.has(path)) message = '同一部门路径在文件中重复。'
    else if (!knownPaths.has(path) && names.has(name)) message = '该部门名称已在其他路径使用。'
    else if (!knownPaths.has(parentPath)) message = '找不到上级部门，请核对完整路径或先在本表添加上级部门。'
    seenPaths.add(path)
    if (message) rows.push({ ...result, action: 'error', message })
    else if (knownPaths.has(path)) rows.push({ ...result, action: 'skip', message: '部门已存在。' })
    else {
      rows.push({ ...result, action: 'create' })
      entries.push({ name, path, parentPath, parentId: knownPaths.get(parentPath) || undefined })
      knownPaths.set(path, '')
      names.add(name)
    }
  }
  return { kind: 'department', entries, rows: rows.sort((left, right) => left.number - right.number) }
}

export function planUserImport(sheet: readonly ImportSheetRow[], context: {
  departments: readonly OrganizationDepartment[]
  users: readonly User[]
  canCreateInDepartment: (id: string) => boolean
  validateProfile: (profile: UserImportRow) => boolean
}): OrganizationImportPlan {
  if (!sheet[0]?.cells.includes('密码')) throw new Error('用户导入模板缺少「密码」列，请下载最新模板。')
  const data = requireHeaders(sheet, [userImportHeaders, previousUserImportHeaders])
  const byPath = new Map([...departmentPaths(context.departments)].map(([id, path]) => [path, id]))
  const names = new Set(context.departments.map(department => department.name))
  const pending = new Map<string, DepartmentImportRow>()
  const existing = new Map(context.users.map(user => [(user.loginName ?? user.id).toLowerCase(), user]))
  const seen = new Set<string>()
  const entries: UserImportRow[] = []

  function resolveDepartment(path: string): DepartmentImportRow[] | string {
    if (!validDepartmentPath(path)) return '请填写有效的所属部门完整路径，用 / 分隔。'
    const parts = path.split('/')
    if (parts.length > 20) return '部门路径不能超过 20 层。'
    let parentPath = parts[0]!
    let ancestorId = byPath.get(parentPath)
    if (!ancestorId) return '请从已有的顶级部门开始填写完整路径。'
    const missing: DepartmentImportRow[] = []
    for (const name of parts.slice(1)) {
      const childPath = `${parentPath}/${name}`
      const id = byPath.get(childPath)
      if (id) ancestorId = id
      else if (!pending.has(childPath)) {
        const issue = departmentNameIssue(name)
        if (issue) return issue
        if (names.has(name) || missing.some(item => item.name === name)) return `部门「${name}」已在其他路径使用。`
        missing.push({ name, path: childPath, parentPath, parentId: byPath.get(parentPath) })
      }
      parentPath = childPath
    }
    return context.canCreateInDepartment(ancestorId) ? missing : '当前账号无权在此部门新增用户。'
  }

  const rows = data.map(({ number, cells }): PreviewRow => {
    const [name = '', loginName = '', password = '', department = '', mobile = '', email = ''] = cells
    const result = { number, name: name && loginName ? `${name} · ${loginName}` : name || loginName, department }
    const departmentId = byPath.get(department)
    const login = loginName.toLowerCase()
    const previous = existing.get(login)
    let message = ''
    if (cells.length > userImportHeaders.length) message = '存在模板之外的列。'
    else if (!name || !loginName) message = '请填写姓名和登录名。'
    else if (seen.has(login)) message = '同一登录名在文件中重复。'
    else if (previous && (!departmentId || previous.departmentId !== departmentId || previous.name !== name)) message = '登录名已被占用。'
    seen.add(login)
    if (message) return { ...result, action: 'error', message }
    const missing = resolveDepartment(department)
    if (typeof missing === 'string') return { ...result, action: 'error', message: missing }
    if (previous) return { ...result, action: 'skip', message: '用户已存在，保留现有资料。' }
    // 预检与确认导入都会校验原文件，预检结果不携带密码。
    const issue = passwordIssue(password)
    if (issue) return { ...result, action: 'error', message: issue }
    const entry = { name, loginName, departmentId, departmentPath: department, mobile, email }
    if (!context.validateProfile(entry)) return { ...result, action: 'error', message: '请检查姓名、登录名、手机号或邮箱格式。' }
    for (const item of missing) {
      pending.set(item.path, item)
      names.add(item.name)
    }
    entries.push(entry)
    return { ...result, action: 'create' }
  })
  return { kind: 'user', entries, rows, newDepartments: [...pending.values()] }
}
