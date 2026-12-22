// 对照本地 deepseek-harness-master 0.3.0-rc.2 的 snapshots/web/fresh-round-trip/tool-schemas.expected.json。
// 工具目录和助理配置共用此清单。开关独立于资源授权和绑定，条件工具仍按运行环境加载。
type Condition = '需办公技能' | '规划模式' | '团队模式' | '需 MCP 服务'
type Entry = [identifier: string, name: string, description: string, condition?: Condition]

const groups: { title: string; tools: Entry[] }[] = [
  { title: '文件读写与搜索', tools: [
    ['read', '读取文本文件', '按行读取文本文件，可指定起始行和读取范围。'],
    ['read_image', '查看图片', '读取 PNG、JPEG、WebP 或 GIF 图片，供助理识别和分析。'],
    ['write', '写入文件', '创建文本文件，或用新内容完整覆盖已有文件。'],
    ['edit', '编辑文件', '在已有文件中定位原文，替换指定的文本片段。'],
    ['apply_patch', '应用文件补丁', '一次提交多处修改，可新增、编辑、移动或删除文件。'],
    ['glob', '查找文件', '按文件名、路径和通配符查找文件。'],
    ['grep', '搜索文件内容', '按关键词或正则表达式检索正文，返回文件名和匹配行。'],
  ] },
  { title: '命令与后台任务', tools: [
    ['bash', '执行命令', '执行 Shell 命令和脚本。Windows 环境使用 pwsh。'],
    ['job_list', '查询后台任务', '查看运行中和已结束的后台任务、任务编号及状态。'],
    ['job_output', '读取任务输出', '获取后台任务的新增输出或执行结束后的结果。'],
    ['job_kill', '终止后台任务', '按任务编号请求停止正在执行的后台任务。'],
  ] },
  { title: '联网检索', tools: [
    ['web_search', '联网搜索', '根据检索词查找公开信息，返回来源链接及可用的摘要。'],
    ['web_fetch', '网页读取', '获取指定网址的网页内容并转换为可阅读的文本。'],
  ] },
  { title: '文档处理', tools: [
    ['document_convert', '文档格式转换', '将文档转换为指定的输出格式，生成临时文件。', '需办公技能'],
    ['document_recalculate', '表格公式重算', '重新计算工作簿中的公式，生成包含最新结果的副本。', '需办公技能'],
    ['document_render', '文档渲染预览', '将文档页面、幻灯片或工作表选区渲染为图片。', '需办公技能'],
  ] },
  { title: '待办与长期目标', tools: [
    ['todo_write', '维护待办清单', '拆分多步骤工作，记录每项待办及完成进度。'],
    ['create_goal', '创建长期目标', '为当前会话设定持续目标，支持跨轮次继续推进。'],
    ['get_goal', '查看长期目标', '读取当前会话目标、执行状态及修订号。'],
    ['update_goal', '更新长期目标', '更新目标进展，记录完成或受阻情况。'],
  ] },
  { title: '定时任务', tools: [
    ['schedule_create', '创建定时任务', '设置执行时间、重复规则和接收任务的会话。'],
    ['schedule_list', '查询定时任务', '查看各会话创建的定时任务及后续执行安排。'],
    ['schedule_view', '查看任务详情', '按编号查看任务内容、时间规则及投递目标。'],
    ['schedule_edit', '管理定时任务', '修改任务设置，或暂停、恢复、删除指定任务。'],
  ] },
  { title: '用户交互与成果交付', tools: [
    ['ask_user_question', '向用户提问', '请求补充信息、选择方案或确认下一步操作。'],
    ['present', '交付成果', '把已生成的文件列为本轮交付成果，供用户查看和下载。'],
    ['exit_plan_mode', '提交计划审批', '将计划交给用户审阅，通过后退出规划模式。', '规划模式'],
  ] },
  { title: '技能与工作流', tools: [
    ['skill', '加载技能', '读取指定技能的完整说明，获取完成任务所需的操作步骤。'],
    ['workflow', '执行工作流脚本', '运行 JavaScript 脚本，编排多个子助理协作并汇总结果。'],
  ] },
  { title: '多助理协作', tools: [
    ['subagent', '创建子助理', '将任务交给拥有独立上下文的新助理，完成后接收结果。'],
    ['subagent_fork', '分叉子助理', '创建继承当前会话上下文的子助理，在独立分支继续工作。'],
    ['list_subagent_models', '查询子助理模型', '列出当前策略允许子助理选用的模型。'],
    ['list_agents', '查询协作助理', '查看主助理和可继续交互的子助理及其状态。'],
    ['send_message', '发送协作消息', '向指定助理发送补充要求、进度或处理结果。'],
    ['wait_agent', '等待协作结果', '等待助理消息、任务完成通知或用户补充要求。'],
    ['team_task_create', '创建团队任务', '向共享看板添加一项待领取的任务。', '团队模式'],
    ['team_task_list', '查询团队任务', '查看任务负责人、依赖、阻塞原因和可领取状态。', '团队模式'],
    ['team_task_get', '查看团队任务', '读取单项任务的最新内容和修订号。', '团队模式'],
    ['team_task_update', '更新团队任务', '按最新修订号领取任务或更新任务进度。', '团队模式'],
  ] },
  { title: 'MCP 资源', tools: [
    ['list_mcp_resources', '查询资源列表', '查询已接入的 MCP 服务提供的资源和访问地址。', '需 MCP 服务'],
    ['list_mcp_resource_templates', '查询资源模板', '查看 MCP 服务支持的参数化资源地址模板。', '需 MCP 服务'],
    ['read_mcp_resource', '读取资源', '根据 MCP 服务名称和资源地址读取指定内容。', '需 MCP 服务'],
  ] },
]

export const dshTools = groups.flatMap(({ title, tools }, order) =>
  tools.map(([toolIdentifier, name, description, condition]) => ({
    type: '工具' as const, builtInTool: true as const,
    id: 'dsh:' + toolIdentifier, toolIdentifier, name, description, purpose: title, order, condition,
  })))

export type DshTool = typeof dshTools[number]

const builtinIds = new Set(dshTools.map(tool => tool.id))
export function isDshToolId(id: string) {
  return builtinIds.has(id)
}

// 本轮允许加载的内置工具。实际调用还需满足技能、模式或 MCP 等运行条件。
export function enabledDshToolIds(disabledIds: readonly string[] = []) {
  const disabled = new Set(disabledIds)
  return dshTools.filter(tool => !disabled.has(tool.id)).map(tool => tool.id)
}
