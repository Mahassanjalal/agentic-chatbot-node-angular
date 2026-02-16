import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AgentLog } from './entities/agent-log.entity';

@Injectable()
export class LoggingService {
  private readonly logger = new Logger(LoggingService.name);

  constructor(
    @InjectRepository(AgentLog)
    private logRepo: Repository<AgentLog>,
  ) {}

  async logDecision(data: {
    conversationId: string;
    action: string;
    reasoning: string;
    userId?: string;
    userRole?: string;
    messageId?: string;
  }): Promise<AgentLog> {
    const log = this.logRepo.create({
      conversationId: data.conversationId,
      action: data.action,
      reasoning: data.reasoning,
      userId: data.userId,
      userRole: data.userRole,
      messageId: data.messageId,
      success: true,
    });
    return this.logRepo.save(log);
  }

  async logToolCall(data: {
    conversationId: string;
    toolName: string;
    input: any;
    userId?: string;
    userRole?: string;
  }): Promise<AgentLog> {
    const log = this.logRepo.create({
      conversationId: data.conversationId,
      action: 'tool_call',
      toolName: data.toolName,
      input: JSON.stringify(data.input),
      userId: data.userId,
      userRole: data.userRole,
    });
    return this.logRepo.save(log);
  }

  async logToolResult(data: {
    conversationId: string;
    toolName: string;
    output: any;
    duration: number;
    success: boolean;
    userId?: string;
    userRole?: string;
  }): Promise<AgentLog> {
    const log = this.logRepo.create({
      conversationId: data.conversationId,
      action: 'tool_result',
      toolName: data.toolName,
      output: JSON.stringify(data.output),
      duration: data.duration,
      success: data.success,
      userId: data.userId,
      userRole: data.userRole,
    });
    return this.logRepo.save(log);
  }

  async logError(data: {
    conversationId: string;
    error: string;
    userId?: string;
    userRole?: string;
  }): Promise<AgentLog> {
    const log = this.logRepo.create({
      conversationId: data.conversationId,
      action: 'error',
      error: data.error,
      success: false,
      userId: data.userId,
      userRole: data.userRole,
    });
    return this.logRepo.save(log);
  }

  async getConversationLogs(conversationId: string): Promise<AgentLog[]> {
    return this.logRepo.find({
      where: { conversationId },
      order: { createdAt: 'ASC' },
    });
  }

  async getAllLogs(limit: number = 100): Promise<AgentLog[]> {
    return this.logRepo.find({
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async getLogsByUser(userId: string): Promise<AgentLog[]> {
    return this.logRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
  }
}
