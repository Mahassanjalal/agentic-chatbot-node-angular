import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Conversation } from './entities/conversation.entity';
import { Message } from './entities/message.entity';
import { ConfigService } from '@nestjs/config';
import { Role } from '../common/enums';

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    @InjectRepository(Conversation)
    private conversationRepo: Repository<Conversation>,
    @InjectRepository(Message)
    private messageRepo: Repository<Message>,
    private configService: ConfigService,
  ) {}

  async createConversation(
    userId?: string,
    guestSessionId?: string,
  ): Promise<Conversation> {
    const conversation = this.conversationRepo.create({
      userId,
      guestSessionId,
      title: 'New Conversation',
      status: 'active',
    });
    return this.conversationRepo.save(conversation);
  }

  async getConversation(id: string): Promise<Conversation> {
    const conv = await this.conversationRepo.findOne({
      where: { id },
      relations: ['messages'],
    });
    if (!conv) throw new NotFoundException('Conversation not found');
    return conv;
  }

  async getUserConversations(userId: string): Promise<Conversation[]> {
    return this.conversationRepo.find({
      where: { userId },
      order: { updatedAt: 'DESC' },
      select: ['id', 'title', 'status', 'createdAt', 'updatedAt'],
    });
  }

  async getGuestConversations(guestSessionId: string): Promise<Conversation[]> {
    return this.conversationRepo.find({
      where: { guestSessionId },
      order: { updatedAt: 'DESC' },
      select: ['id', 'title', 'status', 'createdAt', 'updatedAt'],
    });
  }

  async addMessage(
    conversationId: string,
    role: string,
    content: string,
    toolCalls?: any,
    toolResults?: any,
  ): Promise<Message> {
    const messageData = {
      conversationId,
      role,
      content,
      toolCalls: toolCalls ? JSON.stringify(toolCalls) : undefined,
      toolResults: toolResults ? JSON.stringify(toolResults) : undefined,
    } as Partial<Message>;
    const message = this.messageRepo.create(messageData);
    return this.messageRepo.save(message);
  }

  async getConversationMessages(
    conversationId: string,
    role: Role,
  ): Promise<Message[]> {
    const limitKey =
      role === Role.ADMIN ? 'admin' : role === Role.GUEST ? 'guest' : 'user';
    const limit =
      this.configService.get<number>(`contextLimits.${limitKey}`) || 20;

    return this.messageRepo
      .find({
        where: { conversationId },
        order: { createdAt: 'DESC' },
        take: limit,
      })
      .then((messages) => messages.reverse());
  }

  async updateConversationTitle(id: string, title: string): Promise<void> {
    await this.conversationRepo.update(id, { title });
  }

  async updateConversationStatus(id: string, status: string): Promise<void> {
    await this.conversationRepo.update(id, { status });
  }

  async deleteConversation(id: string): Promise<void> {
    await this.conversationRepo.delete(id);
  }
}
