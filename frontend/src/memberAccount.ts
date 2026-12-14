const minPasswordLength = 8
export const passwordLengthHint = `至少 ${minPasswordLength} 位`

export function passwordIssue(password: string, label = '密码') {
  if (!password?.trim()) return '请填写' + label
  if (Array.from(password).length < minPasswordLength) return label + passwordLengthHint
  return ''
}

export function passwordResetIssue(password: string, confirmation: string) {
  return passwordIssue(password, '新密码') || (password !== confirmation ? '两次输入的密码不一致' : '')
}
