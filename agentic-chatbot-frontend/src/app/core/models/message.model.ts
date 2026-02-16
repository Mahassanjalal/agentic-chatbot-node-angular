export interface Message {
  id?: string;
  conversationId?: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  toolCalls?: ToolCall[];
  timestamp?: string;
  isTyping?: boolean;
}

export interface ToolCall {
  name: string;
  args: any;
  result?: any;
}

export interface Conversation {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  messages?: Message[];
}

export interface ChatEvent {
  conversationId: string;
  message?: Message;
  isTyping?: boolean;
}
