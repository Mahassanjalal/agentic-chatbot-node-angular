import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('agent_logs')
export class AgentLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  conversationId: string;

  @Column({ nullable: true })
  messageId: string;

  @Column()
  action: string; // tool_call, respond, handoff, error, decision

  @Column({ nullable: true })
  toolName: string;

  @Column({ type: 'text', nullable: true })
  input: string; // JSON

  @Column({ type: 'text', nullable: true })
  output: string; // JSON

  @Column({ type: 'text', nullable: true })
  reasoning: string;

  @Column({ nullable: true })
  duration: number; // ms

  @Column({ default: true })
  success: boolean;

  @Column({ type: 'text', nullable: true })
  error: string;

  @Column({ nullable: true })
  userId: string;

  @Column({ nullable: true })
  userRole: string;

  @CreateDateColumn()
  createdAt: Date;
}
