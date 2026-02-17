import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { ConsentType, ConsentStatus } from '../../common/enums';

/**
 * HIPAA-compliant patient consent tracking
 * All data storage requires explicit consent
 */
@Entity('patient_consents')
export class PatientConsent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  userId: string;

  @ManyToOne(() => User, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  /** For guest users */
  @Column({ nullable: true })
  guestSessionId: string;

  @Column({
    type: 'varchar',
    enum: ConsentType,
  })
  consentType: ConsentType;

  @Column({
    type: 'varchar',
    enum: ConsentStatus,
    default: ConsentStatus.PENDING,
  })
  status: ConsentStatus;

  /** IP address when consent was given (for audit) */
  @Column({ nullable: true })
  ipAddress: string;

  /** User agent when consent was given (for audit) */
  @Column({ nullable: true })
  userAgent: string;

  /** The exact consent text shown to user */
  @Column({ type: 'text' })
  consentText: string;

  /** Digital signature or acknowledgment */
  @Column({ nullable: true })
  acknowledgmentMethod: string;

  @Column({ nullable: true })
  grantedAt: Date;

  @Column({ nullable: true })
  revokedAt: Date;

  /** Consent expiration (e.g., 1 year from grant) */
  @Column({ nullable: true })
  expiresAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
