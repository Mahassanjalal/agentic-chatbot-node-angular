import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('human_handoffs')
export class HumanHandoff {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  conversationId: string;

  @Column({ nullable: true })
  userId: string;

  @Column({ type: 'text' })
  reason: string;

  @Column({ type: 'text', nullable: true })
  agentSummary: string; // AI summary of conversation for human agent

  @Column({ default: 'pending' })
  status: string; // pending, assigned, in_progress, resolved, closed

  @Column({ nullable: true })
  assignedAgent: string;

  @Column({ nullable: true })
  priority: string;

  @Column({ type: 'text', nullable: true })
  resolution: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
