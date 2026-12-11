import { validResourceEndpoint } from '@/resourceGovernance'

export const mcpTransportLabels = { http: 'Streamable HTTP', sse: 'SSE', stdio: '本地命令 stdio' } as const
export type McpTransport = keyof typeof mcpTransportLabels
export type McpConfiguration = { transport: 'http' | 'sse' }
  | { transport: 'stdio'; command: string; args: string[]; envKeys: string[] }

export interface McpImportDraft {
  name: string
  endpoint: string
  mcpConfig: McpConfiguration
  credentialMode: 'none' | 'organization'
  credentialValue?: string
}

export function connectionTargetIssue(endpoint: string, config?: McpConfiguration) {
  if (config?.transport === 'stdio') return config.command.trim() ? '' : '请输入启动程序。'
  return validResourceEndpoint(endpoint) ? '' : '请输入完整的 HTTP 或 HTTPS 服务地址，地址中不能包含凭据、查询参数或片段。'
}

export function mcpImportIssue(draft: McpImportDraft) {
  if (!draft.name.trim()) return '请输入服务名称。'
  if (draft.name.trim().length > 80) return '服务名称最多 80 个字符。'
  return connectionTargetIssue(draft.endpoint, draft.mcpConfig)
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

export function mcpStdioFromFields(command: string, args: string, environment: string): McpConfiguration {
  const argsList = args.split(/\r?\n/).filter(line => line.trim())
  const envKeys = environment.split(/\r?\n/).map(line => line.split('=', 1)[0]!.trim()).filter(Boolean)
  return { transport: 'stdio', command: command.trim(), args: argsList, envKeys: [...new Set(envKeys)] }
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}

export function parseMcpImport(text: string): McpImportDraft {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('JSON 格式错误，请检查配置内容。')
  }
  const root = record(parsed)
  if (!root) throw new Error('服务配置须为 JSON 对象。')
  const entries = Object.entries(record(root.mcpServers ?? root.mcp_servers ?? root) ?? {})
  if (entries.length !== 1) throw new Error('一次只能导入一台 MCP 服务，请保留一个服务条目。')
  const [name, value] = entries[0]!
  const config = record(value)
  if (!config) throw new Error('服务条目须为 JSON 对象。')

  const auth = config.auth ?? config.authentication
  const authFields = record(auth)
  const mode = typeof auth === 'string' ? auth.toLowerCase() : String(authFields?.type ?? 'none').toLowerCase()
  if ([mode, config.type, config.authType, config.authorization, authFields?.grantType].some(value => typeof value === 'string' && /oauth/i.test(value))
    || Object.keys(config).some(key => /oauth/i.test(key))) {
    throw new Error('当前版本暂不支持 OAuth。')
  }
  if (!['none', 'bearer'].includes(mode)) throw new Error('当前仅支持无需认证或 Bearer Token。')

  const endpoint = typeof config.url === 'string' ? config.url.trim() : ''
  const command = typeof config.command === 'string' ? config.command.trim() : ''
  if (Boolean(endpoint) === Boolean(command)) throw new Error('请在 url 和 command 中填写一项。')
  const transport = config.transport ?? config.type
  if (transport !== undefined && !(command ? ['stdio'] : ['http', 'streamable-http', 'streamableHttp', 'sse']).includes(String(transport))) {
    throw new Error('连接方式与 url 或 command 不匹配。')
  }

  const headers = Object.entries(record(config.headers) ?? {})
  if (config.headers !== undefined && (!record(config.headers) || headers.some(([key]) => key.toLowerCase() !== 'authorization') || headers.length > 1)) {
    throw new Error('当前仅支持 Authorization 请求头。')
  }
  const authorization = headers[0]?.[1]
  const bearer = typeof authorization === 'string' ? /^Bearer\s+(\S+)$/i.exec(authorization.trim())?.[1] : undefined
  if (authorization !== undefined && !bearer) throw new Error('Authorization 须采用 Bearer Token 格式。')
  const credentialValue = bearer ?? (typeof authFields?.token === 'string' ? authFields.token.trim() : '')
  const usesBearer = !!bearer || mode === 'bearer' || !!credentialValue

  if (!command) return { name, endpoint, mcpConfig: { transport: transport === 'sse' ? 'sse' : 'http' },
    credentialMode: usesBearer ? 'organization' : 'none', credentialValue }

  if (usesBearer) throw new Error('本地命令 stdio 不支持 HTTP 认证。')
  const args = config.args ?? []
  if (!Array.isArray(args) || !args.every(value => typeof value === 'string')) throw new Error('args 须为字符串数组。')
  const env = record(config.env)
  if (config.env !== undefined && !env) throw new Error('env 须为 JSON 对象。')
  return { name, endpoint: '', mcpConfig: { transport: 'stdio', command, args, envKeys: Object.keys(env ?? {}) }, credentialMode: 'none' }
}

export function simulateMcpImportTest(draft: McpImportDraft) {
  return simulateMcpConnectionTest(draft.credentialMode !== 'organization' || !!mcpImportCredential(draft))
}

export function simulateMcpConnectionTest(hasCredential: boolean) {
  const at = new Date().toISOString()
  if (!hasCredential) {
    return { at, status: '异常' as const, message: '缺少有效的 Bearer Token，请填写凭据后重新测试。' }
  }
  return { at, status: '正常' as const, message: '模拟检测通过。当前原型未获取服务的实际工具清单。' }
}

export function mcpImportCredential(draft: McpImportDraft) {
  const credential = draft.credentialValue?.trim()
  return credential && !/\$\{[^}]+\}/.test(credential) ? credential : undefined
}

export function mcpImportConnectionState(draft: McpImportDraft, enabled: boolean, tested: boolean) {
  if (mcpImportIssue(draft)) return
  const result = tested ? simulateMcpImportTest(draft) : undefined
  if (enabled && result?.status === '异常') return
  return {
    status: enabled ? result?.status ?? '待检测' as const : '已停用' as const,
    checks: result ? [result] : undefined,
    lastCheckedAt: result?.at,
    lastError: result?.status === '异常' ? result.message : undefined,
  }
}
