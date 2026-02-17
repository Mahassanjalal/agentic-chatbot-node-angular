import { Component, OnInit, OnDestroy, ViewChild, ElementRef, AfterViewChecked } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { WebsocketService } from '../../../core/services/websocket.service';
import { ChatService } from '../../../core/services/chat.service';
import { AuthService } from '../../../core/services/auth.service';
import { Message, Conversation } from '../../../core/models/message.model';

@Component({
  selector: 'app-chat-container',
  templateUrl: './chat-container.component.html',
  styleUrls: ['./chat-container.component.scss'],
})
export class ChatContainerComponent implements OnInit, OnDestroy, AfterViewChecked {
  @ViewChild('messagesContainer') private messagesContainer!: ElementRef;

  messages: Message[] = [];
  conversations: Conversation[] = [];
  currentConversationId: string | null = null;
  isTyping = false;
  isConnected = false;
  sidebarOpen = true;
  handoffMessage: string | null = null;
  showDisclaimer = true; // Show medical disclaimer

  private subscriptions: Subscription[] = [];

  constructor(
    private wsService: WebsocketService,
    private chatService: ChatService,
    public authService: AuthService,
    private route: ActivatedRoute,
    private router: Router,
  ) {}

  ngOnInit(): void {
    // Connect WebSocket
    this.wsService.connect();

    // Load conversations
    this.loadConversations();

    // Route params
    this.subscriptions.push(
      this.route.params.subscribe((params) => {
        if (params['conversationId']) {
          this.selectConversation(params['conversationId']);
        }
      }),
    );

    // WebSocket event subscriptions
    this.subscriptions.push(
      this.wsService.onConnectionChange().subscribe((connected) => {
        this.isConnected = connected;
      }),
    );

    this.subscriptions.push(
      this.wsService.onMessageReceived().subscribe((event) => {
        if (event.conversationId === this.currentConversationId && event.message) {
          this.messages.push(event.message);
          this.isTyping = false;
        }
      }),
    );

    this.subscriptions.push(
      this.wsService.onTyping().subscribe((event) => {
        if (event.conversationId === this.currentConversationId) {
          this.isTyping = event.isTyping;
        }
      }),
    );

    this.subscriptions.push(
      this.wsService.onConversationCreated().subscribe((event) => {
        this.currentConversationId = event.conversationId;
        this.conversations.unshift({
          id: event.conversationId,
          title: event.title,
          status: 'active',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }),
    );

    this.subscriptions.push(
      this.wsService.onHandoffInitiated().subscribe((event) => {
        this.handoffMessage = `Your conversation has been escalated to a human agent. Reason: ${event.reason}. A team member will assist you shortly.`;
      }),
    );

    this.subscriptions.push(
      this.wsService.onError().subscribe((event) => {
        this.isTyping = false;
        this.messages.push({
          role: 'system',
          content: event.message,
          timestamp: new Date().toISOString(),
        });
      }),
    );
  }

  ngAfterViewChecked(): void {
    this.scrollToBottom();
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach((s) => s.unsubscribe());
    this.wsService.disconnect();
  }

  loadConversations(): void {
    this.chatService.getConversations().subscribe({
      next: (conversations) => {
        this.conversations = conversations;
      },
      error: (err) => console.error('Failed to load conversations:', err),
    });
  }

  selectConversation(conversationId: string): void {
    if (this.currentConversationId) {
      this.wsService.leaveConversation(this.currentConversationId);
    }

    this.currentConversationId = conversationId;
    this.messages = [];
    this.handoffMessage = null;
    this.wsService.joinConversation(conversationId);

    this.chatService.getMessages(conversationId).subscribe({
      next: (messages) => {
        this.messages = messages;
      },
      error: (err) => console.error('Failed to load messages:', err),
    });
  }

  startNewConversation(): void {
    this.currentConversationId = null;
    this.messages = [];
    this.handoffMessage = null;
  }

  onSendMessage(content: string): void {
    // Add user message to UI immediately
    this.messages.push({
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    });

    // Send through WebSocket
    this.wsService.sendMessage(content, this.currentConversationId || undefined);
  }

  deleteConversation(conversationId: string, event: Event): void {
    event.stopPropagation();
    this.chatService.deleteConversation(conversationId).subscribe({
      next: () => {
        this.conversations = this.conversations.filter((c) => c.id !== conversationId);
        if (this.currentConversationId === conversationId) {
          this.startNewConversation();
        }
      },
    });
  }

  toggleSidebar(): void {
    this.sidebarOpen = !this.sidebarOpen;
  }

  dismissHandoff(): void {
    this.handoffMessage = null;
  }

  logout(): void {
    this.wsService.disconnect();
    this.authService.logout();
  }

  private scrollToBottom(): void {
    try {
      if (this.messagesContainer) {
        this.messagesContainer.nativeElement.scrollTop =
          this.messagesContainer.nativeElement.scrollHeight;
      }
    } catch (err) {}
  }
}
