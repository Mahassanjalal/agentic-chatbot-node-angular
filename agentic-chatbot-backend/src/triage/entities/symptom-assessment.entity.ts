import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { TriageLevel } from '../../common/enums';

/**
 * Symptom assessment record (NON-DIAGNOSTIC)
 * Explicitly does NOT provide medical diagnosis
 * Used only for routing and triage purposes
 */
@Entity('symptom_assessments')
export class SymptomAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  userId: string;

  @ManyToOne(() => User, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column({ nullable: true })
  guestSessionId: string;

  @Column()
  conversationId: string;

  /** Raw symptom description from patient */
  @Column({ type: 'text' })
  symptomDescription: string;

  /** Extracted symptoms (for routing only) */
  @Column({ type: 'simple-json', nullable: true })
  extractedSymptoms: string[];

  /** Duration reported */
  @Column({ nullable: true })
  reportedDuration: string;

  /** Severity self-reported (1-10) */
  @Column({ type: 'int', nullable: true })
  selfReportedSeverity: number;

  /** Triage level determined by agent */
  @Column({
    type: 'varchar',
    enum: TriageLevel,
    default: TriageLevel.INFORMATIONAL,
  })
  triageLevel: TriageLevel;

  /** Agent reasoning (audit trail) */
  @Column({ type: 'text', nullable: true })
  triageReasoning: string;

  /** Was safety alert triggered? */
  @Column({ default: false })
  safetyAlertTriggered: boolean;

  /** Recommended action (NOT treatment) */
  @Column({ type: 'text', nullable: true })
  recommendedAction: string;

  /**
   * DISCLAIMER: This is NOT a medical diagnosis.
   * Always shown to patient.
   */
  @Column({
    type: 'text',
    default:
      'This assessment does not constitute medical advice or diagnosis. Please consult a healthcare professional for proper evaluation.',
  })
  disclaimer: string;

  /** Consent given for this assessment */
  @Column({ default: false })
  consentGiven: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
