import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { FollowUp } from './entities/follow-up.entity';
import { FollowUpStatus, Department } from '../common/enums';

export interface CreateFollowUpDto {
  userId?: string;
  guestSessionId?: string;
  appointmentId?: string;
  department?: Department;
  purpose: string;
  scheduledDate?: Date;
  preferredContactMethod?: string;
  contactInfo?: string;
  reminderFrequencyDays?: number;
}

@Injectable()
export class FollowUpService {
  private readonly logger = new Logger(FollowUpService.name);

  constructor(
    @InjectRepository(FollowUp)
    private readonly followUpRepository: Repository<FollowUp>,
  ) {}

  /**
   * Create a new follow-up
   */
  async createFollowUp(dto: CreateFollowUpDto): Promise<FollowUp> {
    const referenceNumber = `FU-${Date.now().toString(36).toUpperCase()}-${uuidv4().slice(0, 4).toUpperCase()}`;

    const followUp = this.followUpRepository.create({
      ...dto,
      referenceNumber,
      status: dto.scheduledDate
        ? FollowUpStatus.SCHEDULED
        : FollowUpStatus.PENDING_CONFIRMATION,
      consentGiven: true, // Would verify in production
    });

    this.logger.log(`Follow-up created: ${referenceNumber}`);
    return this.followUpRepository.save(followUp);
  }

  /**
   * Get follow-up by reference number
   */
  async getByReferenceNumber(
    referenceNumber: string,
  ): Promise<FollowUp | null> {
    return this.followUpRepository.findOne({
      where: { referenceNumber },
    });
  }

  /**
   * Get patient's follow-ups
   */
  async getPatientFollowUps(
    userId?: string,
    guestSessionId?: string,
  ): Promise<FollowUp[]> {
    const whereClause: any = {};

    if (userId) {
      whereClause.userId = userId;
    } else if (guestSessionId) {
      whereClause.guestSessionId = guestSessionId;
    } else {
      return [];
    }

    return this.followUpRepository.find({
      where: whereClause,
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Get pending follow-ups (for reminder system)
   */
  async getPendingFollowUps(): Promise<FollowUp[]> {
    return this.followUpRepository.find({
      where: [
        { status: FollowUpStatus.SCHEDULED },
        { status: FollowUpStatus.PENDING_CONFIRMATION },
      ],
      order: { scheduledDate: 'ASC' },
    });
  }

  /**
   * Update follow-up status
   */
  async updateStatus(
    referenceNumber: string,
    status: FollowUpStatus,
    notes?: string,
  ): Promise<FollowUp | null> {
    const followUp = await this.getByReferenceNumber(referenceNumber);
    if (!followUp) return null;

    followUp.status = status;
    if (notes) followUp.notes = notes;

    return this.followUpRepository.save(followUp);
  }

  /**
   * Reschedule follow-up
   */
  async reschedule(
    referenceNumber: string,
    newDate: Date,
  ): Promise<FollowUp | null> {
    const followUp = await this.getByReferenceNumber(referenceNumber);
    if (!followUp) return null;

    followUp.scheduledDate = newDate;
    followUp.status = FollowUpStatus.RESCHEDULED;

    return this.followUpRepository.save(followUp);
  }

  /**
   * Mark follow-up as completed
   */
  async complete(
    referenceNumber: string,
    notes?: string,
  ): Promise<FollowUp | null> {
    return this.updateStatus(referenceNumber, FollowUpStatus.COMPLETED, notes);
  }

  /**
   * Cancel follow-up
   */
  async cancel(
    referenceNumber: string,
    reason?: string,
  ): Promise<FollowUp | null> {
    return this.updateStatus(referenceNumber, FollowUpStatus.CANCELLED, reason);
  }

  /**
   * Record reminder sent
   */
  async recordReminderSent(referenceNumber: string): Promise<void> {
    await this.followUpRepository.update(
      { referenceNumber },
      { lastReminderSent: new Date() },
    );
  }
}
