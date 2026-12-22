export interface RuntimePlugin {
  name: string
  hint: string
}

export const enginePlugins = {
  agentLoop: {
    react: { name: 'ReAct', hint: '根据工具返回的结果决定下一步操作' },
    'plan-execute': { name: 'Plan and Execute', hint: '先制定计划，再逐步执行任务' },
    'dsh-loop-engine': { name: 'Loop Engine', hint: '为新会话指定外部执行引擎' },
  },
  toolRegistry: {
    native: { name: 'Native', hint: '由模型直接调用工具并读取结果' },
    ptc: { name: 'PTC', hint: '由模型编写代码，组合调用多个工具' },
  },
  compaction: {
    basic: { name: 'Basic Compaction', hint: '用模型总结较早的对话，保留近期原文' },
    'dsh-compaction-instant': { name: 'Instant Compaction', hint: '按规则精简历史内容，无需调用模型' },
    'dsh-hypercompact': { name: 'Hypercompact', hint: '按请求大小压缩，支持找回历史原文' },
  },
}

export const strategyPlugins = {
  planning: {
    todo: { name: 'Todo', hint: '拆分任务并用待办清单跟踪进度' },
  },
  review: {
    goal: { name: 'Goal', hint: '对照目标检查进度，持续受阻时暂停' },
    'dsh-autopilot': { name: 'Autopilot', hint: '按验收条件检查结果，未通过时尝试修复' },
  },
  context: {
    instructions: { name: 'Agent Instructions + Time Context', hint: '向助理提供项目指令和当前时间' },
    'dsh-baize-rules': { name: 'Baize Rules', hint: '按范围注入必须遵守的规则与限制' },
  },
  memory: {
    'dsh-suzu-memory': { name: 'Suzu Memory', hint: '整理并检索与当前任务相关的记忆' },
    'dsh-memory': { name: 'DSH Memory', hint: '将近期记忆和关键词匹配结果带入会话' },
  },
  routing: {
    subagent: { name: 'Subagent Model Selection', hint: '为子 Agent 选择模型，保留主会话模型' },
    'dsh-submodel': { name: 'Submodel', hint: '按任务分配执行模型或专家模型' },
  },
  guard: {
    reminder: { name: 'Repeat Tool Reminder', hint: '连续重复相同工具调用时提醒助理调整' },
    'dsh-agent-loop-guard': { name: 'Agent Loop Guard', hint: '拦截无进展的重复调用与循环输出' },
  },
}
