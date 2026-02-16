import { Component, Input } from '@angular/core';
import { Message } from '../../../core/models/message.model';

@Component({
  selector: 'app-chat-message',
  templateUrl: './chat-message.component.html',
  styleUrls: ['./chat-message.component.scss'],
})
export class ChatMessageComponent {
  @Input() message!: Message;

  get isUser(): boolean {
    return this.message.role === 'user';
  }

  get isSystem(): boolean {
    return this.message.role === 'system';
  }

  get hasToolCalls(): boolean {
    return !!this.message.toolCalls && this.message.toolCalls.length > 0;
  }

  get formattedContent(): string {
    return this.message.content;
  }

  get formattedTime(): string {
    if (!this.message.timestamp) return '';
    const date = new Date(this.message.timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
}
