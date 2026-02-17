import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { FollowUpStatus, Department } from '../../common/enums';

/**
 * Follow-up tracking for patient care continuity
 * Requires consent for storage
 */
@Entity('follow_ups')
export class FollowUp {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  userId: string;

  @ManyToOne(() => User, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column({ nullable: true })
  guestSessionId: string;

  /** Related appointment ID if any */
  @Column({ nullable: true })
  appointmentId: string;

  /** Follow-up reference number */
  @Column({ unique: true })
  referenceNumber: string;

  @Column({
    type: 'varchar',
    enum: FollowUpStatus,
    default: FollowUpStatus.SCHEDULED,
  })
  status: FollowUpStatus;

  /** Department for follow-up */
  @Column({
    type: 'varchar',
    enum: Department,
    nullable: true,
  })
  department: Department;

  /** Purpose of follow-up */
  @Column({ type: 'text' })
  purpose: string;

  /** Scheduled follow-up date */
  @Column({ nullable: true })
  scheduledDate: Date;

  /** Preferred contact method */
  @Column({ default: 'chat' })
  preferredContactMethod: string;

  /** Contact information (encrypted in production) */
  @Column({ nullable: true })
  contactInfo: string;

  /** Reminder frequency (days) */
  @Column({ type: 'int', default: 7 })
  reminderFrequencyDays: number;

  /** Last reminder sent */
  @Column({ nullable: true })
  lastReminderSent: Date;

  /** Notes from follow-up */
  @Column({ type: 'text', nullable: true })
  notes: string;

  /** Consent given for follow-up contact */
  @Column({ default: false })
  consentGiven: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
