import { Role } from '../enums';

export interface AgentTool {
  name: string;
  description: string;
  parameters: Record<string, any>;
  allowedRoles: Role[];
  execute(args: any, context: ToolExecutionContext): Promise<ToolResult>;
}

export interface ToolExecutionContext {
  userId?: string;
  role: Role;
  conversationId: string;
  sessionId?: string;
}

export interface ToolResult {
  success: boolean;
  data?: any;
  message: string;
  error?: string;
}

export interface AgentDecision {
  action: 'tool_call' | 'respond' | 'handoff' | 'clarify';
  toolName?: string;
  toolArgs?: any;
  reasoning: string;
  response?: string;
}

export interface ConversationContext {
  conversationId: string;
  userId?: string;
  role: Role;
  messages: Array<{ role: string; content: string }>;
  shortTermMemory: Record<string, any>;
  longTermMemory: Record<string, any>;
  retrievedKnowledge: string[];
}
