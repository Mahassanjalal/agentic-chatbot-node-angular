import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ChatService } from './chat.service';
import { HealthcareOrchestratorService } from '../agent/healthcare-orchestrator.service';
import { Role } from '../common/enums';

@WebSocketGateway({
  cors: {
    origin: '*',
    credentials: true,
  },
  namespace: '/chat',
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(ChatGateway.name);

  constructor(
    private chatService: ChatService,
    private healthcareOrchestrator: HealthcareOrchestratorService,
    private jwtService: JwtService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token =
        client.handshake.auth?.token ||
        client.handshake.headers?.authorization?.split(' ')[1];

      if (token) {
        const payload = await this.jwtService.verifyAsync(token);
        client.data.user = {
          id: payload.sub,
          email: payload.email,
          role: payload.role,
          name: payload.name,
          isGuest: payload.isGuest || false,
        };
      } else {
        client.data.user = {
          id: `guest_${client.id}`,
          role: Role.GUEST,
          name: 'Guest',
          isGuest: true,
        };
      }

      this.logger.log(
        `Client connected: ${client.id} (${client.data.user.role})`,
      );
      client.emit('connected', {
        userId: client.data.user.id,
        role: client.data.user.role,
      });
    } catch (error) {
      this.logger.error(`Connection error: ${error.message}`);
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('sendMessage')
  async handleMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { content: string; conversationId?: string },
  ) {
    const user = client.data.user;

    try {
      // Create or get conversation
      let conversationId = data.conversationId;
      if (!conversationId) {
        const conversation = user.isGuest
          ? await this.chatService.createConversation(undefined, user.id)
          : await this.chatService.createConversation(user.id);
        conversationId = conversation.id;
        client.emit('conversationCreated', {
          conversationId,
          title: 'New Conversation',
        });
      }

      // Generate message ID
      const messageId = `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      // Save user message
      await this.chatService.addMessage(conversationId, 'user', data.content);

      // Emit typing indicator
      client.emit('agentTyping', { conversationId, isTyping: true });

      // Process through healthcare orchestrator
      const response = await this.healthcareOrchestrator.processMessage({
        conversationId,
        messageId,
        userMessage: data.content,
        userId: user.isGuest ? undefined : user.id,
        guestSessionId: user.isGuest ? user.id : undefined,
        role: user.role as Role,
      });

      // Save assistant response
      await this.chatService.addMessage(
        conversationId,
        'assistant',
        response.message,
      );

      // Update conversation title if first message
      if (!data.conversationId) {
        const title =
          data.content.substring(0, 50) +
          (data.content.length > 50 ? '...' : '');
        await this.chatService.updateConversationTitle(conversationId, title);
      }

      // Stop typing indicator
      client.emit('agentTyping', { conversationId, isTyping: false });

      // Send response
      client.emit('messageReceived', {
        conversationId,
        message: {
          role: 'assistant',
          content: response.message,
          agentType: response.agentType,
          toolsUsed: response.toolsUsed,
          disclaimer: response.disclaimer,
          timestamp: new Date().toISOString(),
        },
      });

      // Handle human handoff if needed
      if (response.requiresHandoff) {
        client.emit('humanHandoffInitiated', {
          conversationId,
          reason: response.handoffReason,
        });
      }
    } catch (error) {
      this.logger.error(
        `Message processing error: ${error.message}`,
        error.stack,
      );
      client.emit('agentTyping', {
        conversationId: data.conversationId,
        isTyping: false,
      });
      client.emit('error', {
        message:
          'An error occurred while processing your message. Please try again.',
        conversationId: data.conversationId,
      });
    }
  }

  @SubscribeMessage('joinConversation')
  async handleJoinConversation(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: string },
  ) {
    client.join(`conversation_${data.conversationId}`);
    this.logger.log(
      `Client ${client.id} joined conversation ${data.conversationId}`,
    );
  }

  @SubscribeMessage('leaveConversation')
  async handleLeaveConversation(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { conversationId: string },
  ) {
    client.leave(`conversation_${data.conversationId}`);
  }
}
