import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Conversation, Message } from '../models/message.model';

@Injectable({
  providedIn: 'root',
})
export class ChatService {
  constructor(private http: HttpClient) {}

  getConversations(): Observable<Conversation[]> {
    return this.http.get<Conversation[]>(`${environment.apiUrl}/chat/conversations`);
  }

  getConversation(id: string): Observable<Conversation> {
    return this.http.get<Conversation>(`${environment.apiUrl}/chat/conversations/${id}`);
  }

  getMessages(conversationId: string): Observable<Message[]> {
    return this.http.get<Message[]>(
      `${environment.apiUrl}/chat/conversations/${conversationId}/messages`,
    );
  }

  createConversation(): Observable<Conversation> {
    return this.http.post<Conversation>(`${environment.apiUrl}/chat/conversations`, {});
  }

  deleteConversation(id: string): Observable<void> {
    return this.http.delete<void>(`${environment.apiUrl}/chat/conversations/${id}`);
  }
}
