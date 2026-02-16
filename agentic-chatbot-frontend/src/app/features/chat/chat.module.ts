import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChatRoutingModule } from './chat-routing.module';
import { ChatContainerComponent } from './chat-container/chat-container.component';
import { ChatMessageComponent } from './chat-message/chat-message.component';
import { ChatInputComponent } from './chat-input/chat-input.component';
import { ConversationListComponent } from './conversation-list/conversation-list.component';

@NgModule({
  declarations: [
    ChatContainerComponent,
    ChatMessageComponent,
    ChatInputComponent,
    ConversationListComponent,
  ],
  imports: [CommonModule, FormsModule, ChatRoutingModule],
})
export class ChatModule {}
