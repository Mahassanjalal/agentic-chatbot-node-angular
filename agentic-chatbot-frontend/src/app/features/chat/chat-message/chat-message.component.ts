import { Component, Input } from '@angular/core';
import { Message } from '../../../core/models/message.model';

@Component({
  selector: 'app-chat-message',
  templateUrl: './chat-message.component.html',
  styleUrls: ['./chat-message.component.scss'],
})
export class ChatMessageComponent {
  @Input() message!: Message;

  // Keywords that indicate emergency content
  private readonly emergencyKeywords = [
    'call 911', 'emergency room', 'emergency department',
    'seek immediate', 'life-threatening', 'immediate medical attention'
  ];

  // Keywords that indicate safety/medical disclaimer content
  private readonly safetyKeywords = [
    'this is not medical advice', 'not a diagnosis',
    'consult a healthcare provider', 'speak with your doctor',
    'medical professional', 'disclaimer'
  ];

  // Keywords that suggest medical content
  private readonly medicalKeywords = [
    'symptom', 'treatment', 'medication', 'diagnosis',
    'condition', 'appointment', 'doctor', 'nurse',
    'prescription', 'health', 'medical'
  ];

  get isUser(): boolean {
    return this.message.role === 'user';
  }

  get isSystem(): boolean {
    return this.message.role === 'system';
  }

  get hasToolCalls(): boolean {
    return !!this.message.toolCalls && this.message.toolCalls.length > 0;
  }

  get isEmergencyMessage(): boolean {
    if (this.isUser) return false;
    const content = this.message.content.toLowerCase();
    return this.emergencyKeywords.some(keyword => content.includes(keyword));
  }

  get isSafetyMessage(): boolean {
    if (this.isUser) return false;
    const content = this.message.content.toLowerCase();
    return this.safetyKeywords.some(keyword => content.includes(keyword));
  }

  get hasMedicalDisclaimer(): boolean {
    if (this.isUser) return false;
    const content = this.message.content.toLowerCase();
    // Show disclaimer if message contains medical keywords but doesn't already have disclaimer
    const hasMedicalContent = this.medicalKeywords.some(keyword => content.includes(keyword));
    const alreadyHasDisclaimer = content.includes('this is not medical advice') || 
                                  content.includes('does not constitute medical advice');
    return hasMedicalContent && !alreadyHasDisclaimer;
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
