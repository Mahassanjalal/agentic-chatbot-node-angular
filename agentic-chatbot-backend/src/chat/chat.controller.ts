import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ChatService } from './chat.service';
import { JwtAuthGuard } from '../common/guards';
import { CurrentUser } from '../common/decorators';

@UseGuards(JwtAuthGuard)
@Controller('chat')
export class ChatController {
  constructor(private chatService: ChatService) {}

  @Post('conversations')
  async createConversation(@CurrentUser() user: any) {
    if (user.isGuest) {
      return this.chatService.createConversation(undefined, user.id);
    }
    return this.chatService.createConversation(user.id);
  }

  @Get('conversations')
  async getConversations(@CurrentUser() user: any) {
    if (user.isGuest) {
      return this.chatService.getGuestConversations(user.id);
    }
    return this.chatService.getUserConversations(user.id);
  }

  @Get('conversations/:id')
  async getConversation(@Param('id') id: string) {
    return this.chatService.getConversation(id);
  }

  @Get('conversations/:id/messages')
  async getMessages(@Param('id') id: string, @CurrentUser() user: any) {
    return this.chatService.getConversationMessages(id, user.role);
  }

  @Delete('conversations/:id')
  async deleteConversation(@Param('id') id: string) {
    return this.chatService.deleteConversation(id);
  }
}
