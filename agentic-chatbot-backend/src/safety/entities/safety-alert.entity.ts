import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Conversation } from '../../chat/entities/conversation.entity';
import {
  SafetyTrigger,
  SafetyAlertStatus,
  ProviderType,
} from '../../common/enums';

/**
 * Safety alert tracking for mandatory handoffs
 * Critical for patient safety - high-risk situations
 */
@Entity('safety_alerts')
export class SafetyAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  conversationId: string;

  @ManyToOne(() => Conversation, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'conversationId' })
  conversation: Conversation;

  @Column({ nullable: true })
  userId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column({ nullable: true })
  guestSessionId: string;

  @Column({
    type: 'varchar',
    enum: SafetyTrigger,
  })
  triggerType: SafetyTrigger;

  @Column({
    type: 'varchar',
    enum: SafetyAlertStatus,
    default: SafetyAlertStatus.ACTIVE,
  })
  status: SafetyAlertStatus;

  /** The message that triggered the alert */
  @Column({ type: 'text' })
  triggerMessage: string;

  /** Keywords/phrases that triggered detection */
  @Column({ type: 'simple-json', nullable: true })
  detectedKeywords: string[];

  /** Risk score (0-100) */
  @Column({ type: 'int', default: 0 })
  riskScore: number;

  /** Recommended provider type for handoff */
  @Column({
    type: 'varchar',
    enum: ProviderType,
    nullable: true,
  })
  recommendedProvider: ProviderType;

  /** Agent reasoning for the alert */
  @Column({ type: 'text', nullable: true })
  agentReasoning: string;

  /** Safety message shown to patient */
  @Column({ type: 'text', nullable: true })
  safetyMessageShown: string;

  /** Human responder who handled the alert */
  @Column({ nullable: true })
  responderId: string;

  /** Time when human acknowledged */
  @Column({ nullable: true })
  acknowledgedAt: Date;

  /** Resolution notes */
  @Column({ type: 'text', nullable: true })
  resolutionNotes: string;

  @Column({ nullable: true })
  resolvedAt: Date;

  @CreateDateColumn()
  createdAt: Date;
}
