import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Conversation } from './conversation.entity';

@Entity('messages')
export class Message {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  conversationId: string;

  @Column()
  role: string; // user, assistant, system, tool

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'text', nullable: true })
  toolCalls: string; // JSON string of tool calls

  @Column({ type: 'text', nullable: true })
  toolResults: string; // JSON string of tool results

  @Column({ nullable: true })
  tokenCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => Conversation, (conv) => conv.messages, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'conversationId' })
  conversation: Conversation;
}
