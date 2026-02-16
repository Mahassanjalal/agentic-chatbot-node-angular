import { Injectable } from '@angular/core';
import { Observable, Subject, BehaviorSubject } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { Message, ChatEvent } from '../models/message.model';

@Injectable({
  providedIn: 'root',
})
export class WebsocketService {
  private socket: Socket | null = null;
  private connected$ = new BehaviorSubject<boolean>(false);
  private messageReceived$ = new Subject<ChatEvent>();
  private typing$ = new Subject<{ conversationId: string; isTyping: boolean }>();
  private conversationCreated$ = new Subject<{ conversationId: string; title: string }>();
  private handoffInitiated$ = new Subject<{ conversationId: string; reason: string }>();
  private error$ = new Subject<{ message: string; conversationId?: string }>();

  constructor(private authService: AuthService) {}

  connect(): void {
    if (this.socket?.connected) return;

    const token = this.authService.token;

    this.socket = io(`${environment.wsUrl}/chat`, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    this.socket.on('connect', () => {
      console.log('WebSocket connected');
      this.connected$.next(true);
    });

    this.socket.on('disconnect', () => {
      console.log('WebSocket disconnected');
      this.connected$.next(false);
    });

    this.socket.on('messageReceived', (data: ChatEvent) => {
      this.messageReceived$.next(data);
    });

    this.socket.on('agentTyping', (data: { conversationId: string; isTyping: boolean }) => {
      this.typing$.next(data);
    });

    this.socket.on('conversationCreated', (data: { conversationId: string; title: string }) => {
      this.conversationCreated$.next(data);
    });

    this.socket.on('humanHandoffInitiated', (data: { conversationId: string; reason: string }) => {
      this.handoffInitiated$.next(data);
    });

    this.socket.on('error', (data: { message: string; conversationId?: string }) => {
      this.error$.next(data);
    });

    this.socket.on('connect_error', (error: any) => {
      console.error('WebSocket connection error:', error);
    });
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.connected$.next(false);
  }

  sendMessage(content: string, conversationId?: string): void {
    this.socket?.emit('sendMessage', { content, conversationId });
  }

  joinConversation(conversationId: string): void {
    this.socket?.emit('joinConversation', { conversationId });
  }

  leaveConversation(conversationId: string): void {
    this.socket?.emit('leaveConversation', { conversationId });
  }

  onMessageReceived(): Observable<ChatEvent> {
    return this.messageReceived$.asObservable();
  }

  onTyping(): Observable<{ conversationId: string; isTyping: boolean }> {
    return this.typing$.asObservable();
  }

  onConversationCreated(): Observable<{ conversationId: string; title: string }> {
    return this.conversationCreated$.asObservable();
  }

  onHandoffInitiated(): Observable<{ conversationId: string; reason: string }> {
    return this.handoffInitiated$.asObservable();
  }

  onError(): Observable<{ message: string; conversationId?: string }> {
    return this.error$.asObservable();
  }

  onConnectionChange(): Observable<boolean> {
    return this.connected$.asObservable();
  }

  get isConnected(): boolean {
    return this.connected$.value;
  }
}
