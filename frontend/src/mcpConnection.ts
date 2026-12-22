import { validResourceEndpoint } from '@/resourceGovernance'

export const mcpTransportLabels = { http: 'Streamable HTTP', sse: 'SSE', stdio: '本地命令' } as const
export type McpTransport = keyof typeof mcpTransportLabels
export type McpImportMode = 'manual' | 'paste'

export function mcpImportLabel(service?: { mcpImportMode?: McpImportMode; mcpConfig?: McpConfiguration }) {
  if (!service?.mcpImportMode || !service.mcpConfig) return ''
  const source = service.mcpImportMode === 'paste' ? '粘贴配置' : '手动添加'
  return source + ' · ' + mcpTransportLabels[service.mcpConfig.transport]
}

export interface McpKeyValue {
  key: string
  value: string
  secret: boolean
  ref?: string
}

// 仅保留 JSON 的结构信息。编辑时从已保存的连接配置生成文本，不保存含凭据的原文。
type McpJsonFormat = {
  wrapper: 'mcpServers' | 'mcp_servers' | 'direct'
  serverKey: string
  transportField?: 'transport' | 'type'
  transportValue?: string
  bearerHeader?: string
}
type McpLocalConfig = { transport: 'stdio'; command: string; args: string[]; env?: McpKeyValue[]; cwd?: string; envKeys?: string[] }
export type McpConfiguration = ({ transport: 'http' | 'sse'; headers?: McpKeyValue[]; oauth?: { clientId?: string; scope?: string } }
  | McpLocalConfig) & { jsonFormat?: McpJsonFormat }

export const mcpSecretMask = '****'

// 旧版配置只登记环境变量名。
export function mcpEnvironment(config: McpLocalConfig): McpKeyValue[] {
  return config.env ?? (config.envKeys ?? []).map(key => ({ key, value: '', secret: sensitiveMcpKey(key) }))
}

export interface McpImportDraft {
  mcpImportMode?: McpImportMode
  name: string
  description?: string
  endpoint: string
  mcpConfig: McpConfiguration
  credentialMode: 'none' | 'organization' | 'oauth'
  credentialValue?: string
  // 仅供本轮演示的表单使用，不从 JSON 导入。
  oauthGranted?: boolean
  retryListing?: boolean
}

export interface McpEditDraft extends Omit<McpImportDraft, 'credentialMode'> {
  credentialMode: McpImportDraft['credentialMode'] | 'member' | 'environment'
}

type SavedMcp = {
  endpoint: string
  credentialMode?: McpEditDraft['credentialMode']
  credentialRef?: string
  mcpConfig?: McpConfiguration
  status?: string
  checks?: McpCheck[]
}

export type McpCheck = {
  at: string
  status: '正常' | '异常'
  message: string
  issue?: 'authorization' | 'connect' | 'list'
  tools?: 'empty' | 'partial' | 'stale'
}

export function oauthBinding(draft: SavedMcp) {
  if (draft.credentialMode !== 'oauth' || !draft.mcpConfig || draft.mcpConfig.transport === 'stdio') return
  const oauth = draft.mcpConfig.oauth
  return JSON.stringify([draft.mcpConfig.transport, draft.endpoint.trim(), oauth?.clientId, oauth?.scope])
}

export function hasMcpGrant(draft: McpEditDraft, current?: SavedMcp) {
  return draft.credentialMode === 'oauth' && (draft.oauthGranted ||
    (!!current?.credentialRef && oauthBinding(current) === oauthBinding(draft)))
}

export function retainsMcpToken(current: SavedMcp, draft: McpEditDraft) {
  return draft.credentialMode === 'organization' && current.credentialMode === 'organization'
    && current.endpoint === draft.endpoint.trim() && !!current.credentialRef
}

// 旧的 HTTP 实例未记录 transport，缺省按 Streamable HTTP 比较。
export function sameMcpConfig(a?: McpConfiguration, b?: McpConfiguration) {
  if (a?.transport === 'stdio' && b?.transport === 'stdio') {
    return a.command === b.command && a.cwd === b.cwd && JSON.stringify(a.args) === JSON.stringify(b.args)
      && JSON.stringify(mcpEnvironment(a)) === JSON.stringify(mcpEnvironment(b))
  }
  if (a?.transport === 'stdio' || b?.transport === 'stdio') return false
  return (a?.transport ?? 'http') === (b?.transport ?? 'http')
    && a?.oauth?.clientId === b?.oauth?.clientId && a?.oauth?.scope === b?.oauth?.scope
    && JSON.stringify(a?.headers ?? []) === JSON.stringify(b?.headers ?? [])
}

export function mcpConnectionChanged(current: SavedMcp, draft: McpEditDraft) {
  return current.endpoint !== draft.endpoint.trim()
    || !sameMcpConfig(current.mcpConfig, draft.mcpConfig)
    || (current.credentialMode ?? 'none') !== draft.credentialMode || !!draft.credentialValue?.trim()
}

export function connectionTargetIssue(endpoint: string, config?: McpConfiguration) {
  if (config?.transport === 'stdio') return config.command.trim() ? '' : '请输入启动命令。'
  return validResourceEndpoint(endpoint) ? '' : '请输入完整的 HTTP 或 HTTPS 服务地址，地址中不能包含凭据、查询参数或片段。'
}

export function sensitiveMcpKey(key: string) {
  return /(^|[-_])(authorization|cookie|api[-_]?key|token|secret|password)$/i.test(key.trim())
}

function rowIssue(rows: McpKeyValue[], label: '请求头' | '环境变量', stored: McpKeyValue[] = [], mode: McpEditDraft['credentialMode'] = 'none') {
  const keys = new Set<string>()
  const header = label === '请求头'
  for (const [index, row] of rows.entries()) {
    const key = row.key.trim()
    if (!key) return `请填写第 ${index + 1} 行的${label}名称。`
    const invalid = header ? !/^[a-zA-Z0-9!#$%&'*+.^_\x60|~-]+$/.test(key) : /[\s=\0]/.test(key)
    if (key === '__jsExpr' || invalid) return `第 ${index + 1} 行的${label}名称无效。`
    const normalized = key.toLowerCase().replaceAll('_', '-')
    if (keys.has(normalized)) return `${label}名称重复，请检查「${key}」。`
    keys.add(normalized)
    if (header && normalized === 'authorization' && mode !== 'none') return '当前认证方式已提供凭据，请移除 Authorization 请求头。'
    if (/[\r\n\0]/.test(row.value)) return `${label}「${key}」的值不能包含换行或空字符。`
    if ((row.secret || sensitiveMcpKey(key)) && !row.value.trim()
      && (!row.ref || !stored.some(item => item.secret && item.ref === row.ref))) {
      return `请填写${label}「${key}」的密钥值。`
    }
  }
  return ''
}

// 密钥只保留模拟凭据引用，普通值可在编辑时回显。
export function savedMcpConfig(config: McpConfiguration, makeId: (prefix: string) => string): McpConfiguration {
  function saveRow(row: McpKeyValue) {
    const key = row.key.trim()
    if (!row.secret && !sensitiveMcpKey(key)) return { key, value: row.value, secret: false }
    const prefix = config.transport === 'stdio' ? 'demo-mcp-env' : 'demo-mcp-header'
    return { key, value: '', secret: true, ref: row.value ? makeId(prefix) : row.ref }
  }
  const format = config.jsonFormat ? { jsonFormat: { ...config.jsonFormat } } : {}
  if (config.transport === 'stdio') {
    return { ...format, transport: 'stdio', command: config.command, args: [...config.args],
      env: mcpEnvironment(config).map(saveRow), cwd: config.cwd }
  }
  const headers = config.headers?.map(saveRow)
  return { ...format, transport: config.transport, ...(config.oauth && { oauth: { clientId: config.oauth.clientId, scope: config.oauth.scope } }),
    ...(headers?.length && { headers }) }
}

export function mcpEditJson(service: SavedMcp & { name: string }) {
  const config = service.mcpConfig
  if (!config) return ''
  const format = config.jsonFormat
  const fields: Record<string, unknown> = {}
  if (format?.transportField) fields[format.transportField] = format.transportValue
  else if (!format) fields.transport = config.transport === 'http' ? 'streamable-http' : config.transport
  const values = (rows: McpKeyValue[]) => Object.fromEntries(rows.map(row =>
    [row.key, row.secret || sensitiveMcpKey(row.key) ? mcpSecretMask : row.value]))
  if (config.transport === 'stdio') {
    fields.command = config.command
    if (config.args.length) fields.args = config.args
    if (config.cwd) fields.cwd = config.cwd
    const env = mcpEnvironment(config)
    if (env.length) fields.env = values(env)
  } else {
    fields.url = service.endpoint
    const headers = values(config.headers ?? [])
    if (service.credentialMode === 'organization') {
      if (format?.bearerHeader && service.credentialRef) headers[format.bearerHeader] = 'Bearer ' + mcpSecretMask
      else fields.auth = { type: 'bearer', token: service.credentialRef ? mcpSecretMask : '' }
    }
    if (service.credentialMode === 'oauth') fields.oauth = config.oauth ?? {}
    if (Object.keys(headers).length) fields.headers = headers
  }
  const entry = { [format?.serverKey ?? service.name]: fields }
  return JSON.stringify(format?.wrapper === 'direct' ? entry : { [format?.wrapper ?? 'mcpServers']: entry }, null, 2)
}

export function mcpImportIssue(draft: McpEditDraft, current?: SavedMcp) {
  if (!draft.name.trim()) return '请输入服务名称。'
  if (draft.name.trim().length > 80) return '服务名称最多 80 个字符。'
  if ((draft.credentialMode === 'member' || draft.credentialMode === 'environment')
    && (draft.credentialMode !== current?.credentialMode || draft.credentialValue?.trim())) {
    return '认证方式仅支持无需认证、Bearer Token 或 OAuth。'
  }
  const config = draft.mcpConfig
  if (!Object.hasOwn(mcpTransportLabels, config.transport)) return '请选择 Streamable HTTP、SSE 或本地命令。'
  const targetIssue = connectionTargetIssue(draft.endpoint, config)
  if (targetIssue) return targetIssue
  if (config.transport === 'stdio') {
    if (draft.credentialMode !== 'none') return '本地命令不支持 HTTP 认证。'
    const previous = current?.mcpConfig
    const stored = previous?.transport === 'stdio' && previous.command === config.command ? previous.env : undefined
    const issue = rowIssue(mcpEnvironment(config), '环境变量', stored)
    if (issue) return issue
  } else {
    if (draft.credentialMode === 'oauth') {
      const url = new URL(draft.endpoint.trim())
      if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return 'OAuth 需要 HTTPS 地址，仅本机回环地址可用 HTTP。'
    }
    const stored = current?.endpoint === draft.endpoint.trim() && current.mcpConfig?.transport !== 'stdio'
      ? current.mcpConfig?.headers : undefined
    const issue = rowIssue(config.headers ?? [], '请求头', stored, draft.credentialMode)
    if (issue) return issue
  }
  return ''
}

export function uniqueMcpName(name: string, taken: readonly string[]) {
  const used = new Set(taken.map(item => item.toLocaleLowerCase()))
  const base = name.trim()
  let candidate = base
  for (let index = 2; used.has(candidate.toLocaleLowerCase()); index++) {
    const suffix = `-${index}`
    candidate = base.slice(0, 80 - suffix.length).trimEnd() + suffix
  }
  return candidate
}

export function mcpLocalConfig(command: string, args: string[], env: McpKeyValue[], cwd: string): McpLocalConfig {
  return { transport: 'stdio', command: command.trim(), args: args.map(arg => arg.trim()).filter(Boolean),
    env, cwd: cwd.trim() || undefined }
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}

// 占位符只允许沿用同一服务、相同连接目标和同一字段的旧凭据。
function restoreJsonSecrets(rows: McpKeyValue[], previous: McpKeyValue[] | undefined, header: boolean) {
  for (const row of rows) {
    const saved = previous?.find(item => header ? item.key.toLowerCase() === row.key.toLowerCase() : item.key === row.key)
    if (saved?.secret) row.secret = true
    if (row.value !== mcpSecretMask) continue
    if (!saved?.secret || !saved.ref) throw new Error(`请重新填写${header ? '请求头' : '环境变量'}「${row.key}」的密钥值。`)
    row.value = ''
    row.ref = saved.ref
  }
}

export function parseMcpImport(text: string, current?: SavedMcp): McpImportDraft {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('JSON 格式错误，请检查配置内容。')
  }
  const root = record(parsed)
  if (!root) throw new Error('服务配置须为 JSON 对象。')
  const wrapper = root.mcpServers != null ? 'mcpServers' : root.mcp_servers != null ? 'mcp_servers' : 'direct'
  const entries = Object.entries(record(wrapper === 'direct' ? root : root[wrapper]) ?? {})
  if (entries.length !== 1) throw new Error('一次只能导入一台 MCP 服务，请保留一个服务条目。')
  const [name, value] = entries[0]!
  const config = record(value)
  if (!config) throw new Error('服务条目须为 JSON 对象。')
  const description = typeof config.description === 'string' ? config.description.trim() : undefined

  const auth = config.auth ?? config.authentication
  const authFields = record(auth)
  const mode = String(typeof auth === 'string' ? auth : authFields?.type ?? config.authType ?? 'none').toLowerCase()
  if (!['none', 'bearer', 'oauth', 'oauth2'].includes(mode)) throw new Error('认证方式仅支持无需认证、Bearer Token 或 OAuth。')
  const oauth = record(config.oauth)
  if (config.oauth !== undefined && config.oauth !== true && !oauth) throw new Error('oauth 须为配置对象。')
  const usesOAuth = mode === 'oauth' || mode === 'oauth2' || config.oauth !== undefined

  const endpoint = typeof config.url === 'string' ? config.url.trim() : ''
  const command = typeof config.command === 'string' ? config.command.trim() : ''
  if (Boolean(endpoint) === Boolean(command)) throw new Error('请在 url 和 command 中填写一项。')
  const transport = config.transport ?? config.type
  const jsonFormat: McpJsonFormat = { wrapper, serverKey: name }
  if (transport !== undefined) {
    if (typeof transport !== 'string' || !(command ? ['stdio'] : ['http', 'streamable-http', 'streamableHttp', 'sse']).includes(transport)) {
      throw new Error('连接方式与 url 或 command 不匹配。')
    }
    jsonFormat.transportField = config.transport != null ? 'transport' : 'type'
    jsonFormat.transportValue = transport
  }

  const rawHeaders = record(config.headers)
  if (config.headers !== undefined && !rawHeaders) throw new Error('headers 须为请求头名称和值组成的对象。')
  const headers: McpKeyValue[] = Object.entries(rawHeaders ?? {}).map(([key, value]) => {
    if (typeof value !== 'string') throw new Error('请求头的值须为字符串。')
    return { key: key.trim(), value, secret: sensitiveMcpKey(key) || value.includes('${credential:') }
  })
  const token = typeof authFields?.token === 'string' ? authFields.token.trim() : ''
  if (usesOAuth && (mode === 'bearer' || token)) throw new Error('OAuth 与 Bearer Token 不能同时使用。')
  if (!command) {
    const issue = rowIssue(headers, '请求头', [], usesOAuth ? 'oauth' : token ? 'organization' : 'none')
    if (issue) throw new Error(issue)
    const authIndex = headers.findIndex(row => row.key.toLowerCase() === 'authorization')
    const bearer = /^Bearer\s+(\S+)$/i.exec(headers[authIndex]?.value.trim() ?? '')?.[1]
    if (bearer) {
      jsonFormat.bearerHeader = headers[authIndex]!.key
      headers.splice(authIndex, 1)
    } else if (authIndex >= 0 && mode === 'bearer') throw new Error('Authorization 须采用 Bearer Token 格式。')
    const credentialValue = bearer ?? token
    const mcpConfig: McpConfiguration = { transport: transport === 'sse' ? 'sse' : 'http', jsonFormat }
    const previous = current?.endpoint === endpoint && current.mcpConfig?.transport === mcpConfig.transport ? current : undefined
    const stored = previous?.mcpConfig
    restoreJsonSecrets(headers, stored?.transport === 'stdio' ? undefined : stored?.headers, true)
    if (headers.length) mcpConfig.headers = headers
    if (usesOAuth) {
      const fields = oauth ?? authFields
      const clientId = fields?.clientId ?? fields?.client_id ?? ''
      const scope = fields?.scope ?? ''
      if (typeof clientId !== 'string' || typeof scope !== 'string') throw new Error('OAuth 的 Client ID 和 Scope 须为字符串。')
      if (fields?.clientSecret || fields?.client_secret) throw new Error('OAuth 仅支持公共客户端，请移除 Client Secret。')
      mcpConfig.oauth = { clientId: clientId.trim() || undefined, scope: scope.trim() || undefined }
    }
    const credentialMode = usesOAuth ? 'oauth' : mode === 'bearer' || credentialValue ? 'organization' : 'none'
    const draft: McpImportDraft = { name, description, endpoint, mcpConfig, credentialMode, credentialValue, mcpImportMode: 'paste' }
    if (credentialValue === mcpSecretMask) {
      if (!previous || !retainsMcpToken(previous, draft)) throw new Error('请重新填写 Bearer Token。')
      draft.credentialValue = undefined
    }
    return draft
  }

  if (usesOAuth || mode === 'bearer' || token || headers.length) throw new Error('本地命令不支持 HTTP 认证或请求头。')
  const args = config.args ?? []
  if (!Array.isArray(args) || !args.every(value => typeof value === 'string')) throw new Error('args 须为字符串数组。')
  const rawEnv = record(config.env)
  if (config.env !== undefined && !rawEnv) throw new Error('env 须为 JSON 对象。')
  const env = Object.entries(rawEnv ?? {}).map(([key, value]) => {
    if (typeof value !== 'string') throw new Error('环境变量的值须为字符串。')
    return { key: key.trim(), value, secret: sensitiveMcpKey(key) || value.includes('${credential:') }
  })
  const cwd = config.cwd ?? ''
  if (typeof cwd !== 'string') throw new Error('工作目录 cwd 须为字符串。')
  const previous = current?.mcpConfig
  restoreJsonSecrets(env, previous?.transport === 'stdio' && previous.command === command ? previous.env : undefined, false)
  return { name, description, endpoint: '', mcpConfig: { ...mcpLocalConfig(command, args, env, cwd), jsonFormat },
    credentialMode: 'none', mcpImportMode: 'paste' }
}

// 手动测试和保存共用一次探测的判定。演示地址仅匹配固定示例，不访问网络或启动命令。
export function simulateMcpConnectionTest(draft: McpEditDraft, current?: SavedMcp): McpCheck {
  const at = new Date().toISOString()
  const failure = (issue: McpCheck['issue'], message: string): McpCheck => ({ at, status: '异常', issue, message })
  if (draft.credentialMode === 'oauth' && !hasMcpGrant(draft, current)) {
    return failure('authorization', '请先完成 OAuth 授权，再获取工具列表。')
  }
  if (draft.credentialMode === 'organization' && !(draft.credentialValue?.trim() ? mcpImportCredential(draft)
    : current && retainsMcpToken(current, draft))) {
    return failure('connect', '缺少有效的 Bearer Token，请填写凭据后重新测试。')
  }
  const ok: McpCheck = { at, status: '正常', message: '检测通过。' }
  const same = current && !mcpConnectionChanged(current, draft)
  switch (draft.endpoint.trim()) {
    case 'https://mcp.example.com/offline':
      return failure('connect', '连接超时，请检查服务地址或稍后重试。')
    case 'https://mcp.example.com/list-error':
      if (draft.retryListing || (same && current.checks?.[0]?.status === '正常')) return ok
      return failure('list', '已连接，但未能获取工具列表，请重试。')
    case 'https://mcp.example.com/empty':
      return { ...ok, tools: 'empty', message: '连接成功，暂无可用工具。' }
    case 'https://mcp.example.com/partial':
      return { ...ok, tools: 'partial', message: '仅预览部分工具，保存后同步完整清单。' }
    case 'https://mcp.example.com/refresh-error':
      if (same && current.status === '正常' && !draft.retryListing) {
        return { ...ok, tools: 'stale', message: '工具列表刷新失败，仍使用上次同步的清单。' }
      }
  }
  return ok
}

export function storedMcpTest(service: SavedMcp & { name: string }, retryListing = false) {
  return simulateMcpConnectionTest({ name: service.name, endpoint: service.endpoint,
    credentialMode: service.credentialMode ?? 'none', mcpConfig: service.mcpConfig ?? { transport: 'http' }, retryListing }, service)
}

export function mcpCheckState(check: McpCheck, disabled = false) {
  return { status: disabled ? '已停用' as const : check.status, lastCheckedAt: check.at,
    lastError: check.status === '异常' ? check.message : undefined }
}

export function mcpImportCredential(draft: McpEditDraft) {
  const credential = draft.credentialValue?.trim()
  return credential && !/\$\{[^}]+\}/.test(credential) ? credential : undefined
}

export function mcpImportConnectionState(draft: McpImportDraft, enabled: boolean, tested: boolean) {
  if (mcpImportIssue(draft)) return
  const result = tested || draft.credentialMode === 'oauth' ? simulateMcpConnectionTest(draft) : undefined
  if (enabled && result?.status === '异常') return
  return {
    mcpImportMode: draft.mcpImportMode ?? 'manual',
    status: enabled ? result?.status ?? '待检测' as const : '已停用' as const,
    checks: result ? [result] : undefined,
    lastCheckedAt: result?.at,
    lastError: result?.status === '异常' ? result.message : undefined,
  }
}
