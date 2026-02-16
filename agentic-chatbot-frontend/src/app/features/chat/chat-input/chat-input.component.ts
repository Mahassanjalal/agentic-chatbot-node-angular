import { Component, Output, EventEmitter, Input } from '@angular/core';

@Component({
  selector: 'app-chat-input',
  templateUrl: './chat-input.component.html',
  styleUrls: ['./chat-input.component.scss'],
})
export class ChatInputComponent {
  @Output() sendMessage = new EventEmitter<string>();
  @Input() disabled = false;

  message = '';

  onSubmit(): void {
    const trimmed = this.message.trim();
    if (trimmed && !this.disabled) {
      this.sendMessage.emit(trimmed);
      this.message = '';
    }
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.onSubmit();
    }
  }
}
