import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { PatientConsent } from './entities/patient-consent.entity';
import { ConsentType, ConsentStatus } from '../common/enums';

/**
 * HIPAA-Compliant consent texts
 */
const CONSENT_TEXTS = {
  [ConsentType.DATA_STORAGE]: `
**Data Storage Consent**

By consenting, you authorize us to:
- Store information you provide during this chat session
- Use this information to provide you with better assistance
- Maintain records for quality assurance purposes

Your data will be:
- Encrypted at rest and in transit
- Accessible only to authorized healthcare personnel
- Retained according to applicable regulations
- Never sold to third parties

You may revoke this consent at any time.
  `.trim(),

  [ConsentType.SYMPTOM_HISTORY]: `
**Symptom History Consent**

By consenting, you authorize us to:
- Store symptom information you report
- Use this history to provide context in future conversations
- Share relevant information with your healthcare providers

This information is used for:
- Care continuity
- Better assistance in future interactions
- Quality improvement

You may revoke this consent at any time and request deletion.
  `.trim(),

  [ConsentType.VISIT_HISTORY]: `
**Visit History Consent**

By consenting, you authorize us to:
- Store a limited history of your visits and appointments
- Use this to provide better scheduling assistance
- Remind you of upcoming appointments

Visit history is limited to the past 12 months and includes:
- Appointment dates and departments visited
- General purpose of visit (not medical details)

You may revoke this consent at any time.
  `.trim(),

  [ConsentType.PREFERENCES]: `
**Preferences Storage Consent**

By consenting, you authorize us to store:
- Your communication preferences
- Preferred appointment times
- Language preferences
- Accessibility needs

This helps us personalize your experience.
  `.trim(),

  [ConsentType.FOLLOW_UP_CONTACT]: `
**Follow-Up Contact Consent**

By consenting, you authorize us to:
- Contact you for appointment reminders
- Follow up after visits
- Send health-related notifications

We will only contact you through your preferred method.
  `.trim(),
};

export interface ConsentRequest {
  consentType: ConsentType;
  consentText: string;
  required: boolean;
}

@Injectable()
export class ConsentService {
  private readonly logger = new Logger(ConsentService.name);

  constructor(
    @InjectRepository(PatientConsent)
    private readonly consentRepository: Repository<PatientConsent>,
  ) {}

  /**
   * Get consent text for a specific type
   */
  getConsentText(consentType: ConsentType): string {
    return CONSENT_TEXTS[consentType] || '';
  }

  /**
   * Check if patient has given specific consent
   */
  async hasConsent(
    consentType: ConsentType,
    userId?: string,
    guestSessionId?: string,
  ): Promise<boolean> {
    const whereClause: any = {
      consentType,
      status: ConsentStatus.GRANTED,
    };

    if (userId) {
      whereClause.userId = userId;
    } else if (guestSessionId) {
      whereClause.guestSessionId = guestSessionId;
    } else {
      return false;
    }

    const consent = await this.consentRepository.findOne({
      where: whereClause,
    });

    if (!consent) return false;

    // Check if expired
    if (consent.expiresAt && consent.expiresAt < new Date()) {
      await this.expireConsent(consent.id);
      return false;
    }

    return true;
  }

  /**
   * Get all consents for a patient
   */
  async getPatientConsents(
    userId?: string,
    guestSessionId?: string,
  ): Promise<PatientConsent[]> {
    const whereClause: any = {};

    if (userId) {
      whereClause.userId = userId;
    } else if (guestSessionId) {
      whereClause.guestSessionId = guestSessionId;
    } else {
      return [];
    }

    return this.consentRepository.find({
      where: whereClause,
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Check multiple consents at once
   */
  async checkMultipleConsents(
    consentTypes: ConsentType[],
    userId?: string,
    guestSessionId?: string,
  ): Promise<Map<ConsentType, boolean>> {
    const results = new Map<ConsentType, boolean>();

    for (const type of consentTypes) {
      results.set(type, await this.hasConsent(type, userId, guestSessionId));
    }

    return results;
  }

  /**
   * Record consent grant
   */
  async grantConsent(
    consentType: ConsentType,
    userId?: string,
    guestSessionId?: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<PatientConsent> {
    // Check for existing consent
    const existing = await this.findExistingConsent(
      consentType,
      userId,
      guestSessionId,
    );

    if (existing) {
      // Update existing
      existing.status = ConsentStatus.GRANTED;
      existing.grantedAt = new Date();
      existing.expiresAt = this.calculateExpiry(consentType);
      existing.ipAddress = ipAddress || existing.ipAddress;
      existing.userAgent = userAgent || existing.userAgent;
      existing.revokedAt = undefined as any;
      return this.consentRepository.save(existing);
    }

    // Create new consent
    const consent = this.consentRepository.create({
      userId,
      guestSessionId,
      consentType,
      status: ConsentStatus.GRANTED,
      consentText: CONSENT_TEXTS[consentType],
      ipAddress,
      userAgent,
      acknowledgmentMethod: 'chat_acceptance',
      grantedAt: new Date(),
      expiresAt: this.calculateExpiry(consentType),
    });

    this.logger.log(`Consent granted: ${consentType}`, {
      userId,
      guestSessionId,
    });
    return this.consentRepository.save(consent);
  }

  /**
   * Revoke consent
   */
  async revokeConsent(
    consentType: ConsentType,
    userId?: string,
    guestSessionId?: string,
  ): Promise<PatientConsent | null> {
    const consent = await this.findExistingConsent(
      consentType,
      userId,
      guestSessionId,
    );

    if (!consent) return null;

    consent.status = ConsentStatus.REVOKED;
    consent.revokedAt = new Date();

    this.logger.log(`Consent revoked: ${consentType}`, {
      userId,
      guestSessionId,
    });
    return this.consentRepository.save(consent);
  }

  /**
   * Revoke all consents (right to be forgotten)
   */
  async revokeAllConsents(userId: string): Promise<number> {
    const result = await this.consentRepository.update(
      { userId, status: ConsentStatus.GRANTED },
      { status: ConsentStatus.REVOKED, revokedAt: new Date() },
    );

    this.logger.log(`All consents revoked for user: ${userId}`);
    return result.affected || 0;
  }

  /**
   * Get missing required consents
   */
  async getMissingConsents(
    requiredTypes: ConsentType[],
    userId?: string,
    guestSessionId?: string,
  ): Promise<ConsentRequest[]> {
    const missing: ConsentRequest[] = [];

    for (const type of requiredTypes) {
      const hasIt = await this.hasConsent(type, userId, guestSessionId);
      if (!hasIt) {
        missing.push({
          consentType: type,
          consentText: this.getConsentText(type),
          required: true,
        });
      }
    }

    return missing;
  }

  private async findExistingConsent(
    consentType: ConsentType,
    userId?: string,
    guestSessionId?: string,
  ): Promise<PatientConsent | null> {
    const whereClause: any = { consentType };

    if (userId) {
      whereClause.userId = userId;
    } else if (guestSessionId) {
      whereClause.guestSessionId = guestSessionId;
    }

    return this.consentRepository.findOne({ where: whereClause });
  }

  private async expireConsent(consentId: string): Promise<void> {
    await this.consentRepository.update(consentId, {
      status: ConsentStatus.EXPIRED,
    });
  }

  private calculateExpiry(consentType: ConsentType): Date {
    const expiry = new Date();

    // Different expiry periods by type
    switch (consentType) {
      case ConsentType.DATA_STORAGE:
        expiry.setFullYear(expiry.getFullYear() + 1);
        break;
      case ConsentType.SYMPTOM_HISTORY:
        expiry.setMonth(expiry.getMonth() + 6);
        break;
      case ConsentType.VISIT_HISTORY:
        expiry.setFullYear(expiry.getFullYear() + 1);
        break;
      case ConsentType.PREFERENCES:
        expiry.setFullYear(expiry.getFullYear() + 2);
        break;
      case ConsentType.FOLLOW_UP_CONTACT:
        expiry.setMonth(expiry.getMonth() + 6);
        break;
      default:
        expiry.setFullYear(expiry.getFullYear() + 1);
    }

    return expiry;
  }
}
