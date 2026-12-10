import { formatGrantMemberDetail } from '@/resourceGovernance'
import type { OrganizationDepartment } from '@/stores/organizationAdminData'
import type { User } from '@/stores/platform'

interface OrganizationRow {
  subject: 'department' | 'member'
  id: string
  name: string
  detail?: string
  depth: number
  expandable?: boolean
  disabled?: boolean
}

export function organizationPickerRows(
  departments: OrganizationDepartment[],
  users: User[],
  query: string,
  collapsed: ReadonlySet<string>,
  membersOnly: boolean,
): OrganizationRow[] {
  const departmentNames = new Map(departments.map(department => [department.id, department.name]))
  const match = (text: string) => text.toLocaleLowerCase().includes(query)
  const matchesPerson = (user: User) => {
    const department = departmentNames.get(user.departmentId ?? '') ?? (user.department || '未分配组织')
    return match(`${user.name} ${user.loginName ?? user.id} ${user.email ?? ''} ${department}`)
  }
  const personRow = (user: User, depth: number): OrganizationRow => ({
    subject: 'member', id: user.id, name: user.name, detail: formatGrantMemberDetail(user), depth,
  })
  function branch(parentId: string | undefined, depth: number, parentMatches: boolean): OrganizationRow[] {
    return departments.filter(department => (department.parentId || undefined) === parentId).flatMap(department => {
      const ownMatch = parentMatches || match(department.name)
      const children = branch(department.id, depth + 1, ownMatch)
      const people = users.filter(user => user.departmentId === department.id && (ownMatch || matchesPerson(user)))
      const expandable = children.length > 0 || people.length > 0
      if (!expandable && (membersOnly || !ownMatch)) return []
      const row: OrganizationRow = {
        subject: 'department', id: department.id, name: department.name, depth, expandable, disabled: membersOnly,
      }
      return query || !collapsed.has(department.id) ? [row, ...children, ...people.map(user => personRow(user, depth + 1))] : [row]
    })
  }
  return [
    ...branch(undefined, 0, false),
    ...users.filter(user => !departmentNames.has(user.departmentId ?? '') && matchesPerson(user)).map(user => personRow(user, 0)),
  ]
}
