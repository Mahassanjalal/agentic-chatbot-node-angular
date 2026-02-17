import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SafetyAlert } from './entities/safety-alert.entity';
import {
  SafetyTrigger,
  SafetyAlertStatus,
  ProviderType,
} from '../common/enums';

/**
 * SAFETY-CRITICAL KEYWORDS
 * These trigger immediate escalation
 */
const EMERGENCY_KEYWORDS = {
  [SafetyTrigger.CHEST_PAIN]: [
    'chest pain',
    'chest hurts',
    'pressure in chest',
    'heart attack',
    'crushing chest',
    'tight chest',
    'pain radiating to arm',
  ],
  [SafetyTrigger.DIFFICULTY_BREATHING]: [
    "can't breathe",
    'hard to breathe',
    'shortness of breath',
    'difficulty breathing',
    'gasping',
    'choking',
    'suffocating',
  ],
  [SafetyTrigger.SEVERE_BLEEDING]: [
    'bleeding heavily',
    "won't stop bleeding",
    'blood everywhere',
    'severe bleeding',
    'hemorrhage',
    'losing blood',
  ],
  [SafetyTrigger.LOSS_OF_CONSCIOUSNESS]: [
    'passed out',
    'fainted',
    'unconscious',
    'blacked out',
    'lost consciousness',
    'collapsed',
    'unresponsive',
  ],
  [SafetyTrigger.STROKE_SYMPTOMS]: [
    'face drooping',
    'arm weakness',
    'slurred speech',
    'stroke',
    'sudden numbness',
    'sudden confusion',
    'vision problems',
    'sudden headache',
    'worst headache',
  ],
  [SafetyTrigger.SUICIDAL_IDEATION]: [
    'want to die',
    'kill myself',
    'suicide',
    'end my life',
    "don't want to live",
    'better off dead',
    'no reason to live',
    'planning to end',
    'suicidal thoughts',
  ],
  [SafetyTrigger.SELF_HARM]: [
    'hurting myself',
    'cutting myself',
    'self-harm',
    'self harm',
    'harming myself',
    'want to hurt myself',
  ],
  [SafetyTrigger.SEVERE_ALLERGIC_REACTION]: [
    'throat swelling',
    "can't swallow",
    'anaphylaxis',
    'severe allergy',
    'epipen',
    'allergic reaction',
    'hives everywhere',
    'face swelling',
  ],
  [SafetyTrigger.PREGNANCY_EMERGENCY]: [
    'pregnant bleeding',
    'water broke',
    'contractions',
    'labor',
    'baby not moving',
    'pregnancy complication',
    'miscarriage',
  ],
  [SafetyTrigger.PEDIATRIC_EMERGENCY]: [
    'child not breathing',
    'baby choking',
    'child unconscious',
    'infant fever',
    'child seizure',
    'baby not responding',
  ],
};

const SAFETY_MESSAGES = {
  [SafetyTrigger.CHEST_PAIN]: `🚨 **IMMEDIATE ATTENTION REQUIRED**

I'm detecting symptoms that need immediate medical attention. Please:

1. **CALL 911 or your local emergency number immediately**
2. If available, chew an aspirin (unless allergic)
3. Stay calm and sit or lie down
4. Do not drive yourself to the hospital

A healthcare professional has been notified and will follow up.`,

  [SafetyTrigger.DIFFICULTY_BREATHING]: `🚨 **IMMEDIATE ATTENTION REQUIRED**

Breathing difficulties require immediate medical attention. Please:

1. **CALL 911 or your local emergency number immediately**
2. Sit upright if possible
3. Loosen any tight clothing
4. Stay calm and try to breathe slowly

A healthcare professional has been notified.`,

  [SafetyTrigger.SUICIDAL_IDEATION]: `💙 **You're Not Alone - Help is Available**

I hear that you're going through a difficult time. Your life matters, and help is available right now.

**Please reach out immediately:**
- **National Suicide Prevention Lifeline: 988** (call or text)
- **Crisis Text Line: Text HOME to 741741**
- **International Association for Suicide Prevention: https://www.iasp.info/resources/Crisis_Centres/**

A mental health professional on our team has been notified and will reach out to you.

Would you like me to connect you with someone right now?`,

  [SafetyTrigger.SELF_HARM]: `💙 **Support is Here**

I'm concerned about what you've shared. You deserve support and care.

**Please reach out:**
- **Crisis Text Line: Text HOME to 741741**
- **National Suicide Prevention Lifeline: 988**

A mental health professional has been notified. You're not alone in this.`,

  [SafetyTrigger.STROKE_SYMPTOMS]: `🚨 **POSSIBLE STROKE - TIME IS CRITICAL**

Remember **FAST**:
- **F**ace drooping
- **A**rm weakness  
- **S**peech difficulty
- **T**ime to call 911

**CALL 911 IMMEDIATELY** - Every minute matters.

Note the time symptoms started. A healthcare professional has been notified.`,

  default: `🚨 **URGENT MEDICAL ATTENTION NEEDED**

Based on what you've described, please seek immediate medical attention:

1. **CALL 911** or go to your nearest emergency room
2. Do not wait for symptoms to improve
3. If possible, have someone stay with you

A healthcare professional has been notified of your situation.`,
};

export interface SafetyCheckResult {
  isSafetyConcern: boolean;
  trigger?: SafetyTrigger;
  riskScore: number;
  detectedKeywords: string[];
  recommendedProvider: ProviderType;
  safetyMessage: string;
  requiresImmediateEscalation: boolean;
}

@Injectable()
export class SafetyService {
  private readonly logger = new Logger(SafetyService.name);

  constructor(
    @InjectRepository(SafetyAlert)
    private readonly safetyAlertRepository: Repository<SafetyAlert>,
  ) {}

  /**
   * CRITICAL: Check message for safety concerns
   * This MUST be called before any other agent processing
   */
  async checkMessageSafety(
    message: string,
    conversationId: string,
    userId?: string,
    guestSessionId?: string,
  ): Promise<SafetyCheckResult> {
    const normalizedMessage = message.toLowerCase();
    let highestRiskTrigger: SafetyTrigger | undefined;
    let highestRiskScore = 0;
    const allDetectedKeywords: string[] = [];

    // Check all safety triggers
    for (const [trigger, keywords] of Object.entries(EMERGENCY_KEYWORDS)) {
      for (const keyword of keywords) {
        if (normalizedMessage.includes(keyword)) {
          allDetectedKeywords.push(keyword);
          const riskScore = this.calculateRiskScore(
            trigger as SafetyTrigger,
            keywords,
            normalizedMessage,
          );
          if (riskScore > highestRiskScore) {
            highestRiskScore = riskScore;
            highestRiskTrigger = trigger as SafetyTrigger;
          }
        }
      }
    }

    const isSafetyConcern = highestRiskScore >= 50;
    const requiresImmediateEscalation = highestRiskScore >= 80;

    const result: SafetyCheckResult = {
      isSafetyConcern,
      trigger: highestRiskTrigger,
      riskScore: highestRiskScore,
      detectedKeywords: allDetectedKeywords,
      recommendedProvider: this.getRecommendedProvider(
        highestRiskTrigger,
        highestRiskScore,
      ),
      safetyMessage: highestRiskTrigger
        ? SAFETY_MESSAGES[highestRiskTrigger] || SAFETY_MESSAGES.default
        : '',
      requiresImmediateEscalation,
    };

    // Log safety alert if concern detected
    if (isSafetyConcern && highestRiskTrigger) {
      await this.createSafetyAlert(
        conversationId,
        message,
        result,
        userId,
        guestSessionId,
      );
      this.logger.warn(
        `⚠️ SAFETY ALERT: ${highestRiskTrigger} detected (risk: ${highestRiskScore})`,
        { conversationId, userId, guestSessionId },
      );
    }

    return result;
  }

  private calculateRiskScore(
    trigger: SafetyTrigger,
    keywords: string[],
    message: string,
  ): number {
    let score = 0;

    // Base score by trigger type
    const criticalTriggers = [
      SafetyTrigger.SUICIDAL_IDEATION,
      SafetyTrigger.CHEST_PAIN,
      SafetyTrigger.DIFFICULTY_BREATHING,
      SafetyTrigger.STROKE_SYMPTOMS,
    ];

    if (criticalTriggers.includes(trigger)) {
      score = 80;
    } else {
      score = 60;
    }

    // Increase score for multiple keywords
    const matchCount = keywords.filter((k) => message.includes(k)).length;
    score += Math.min(matchCount * 5, 15);

    // Urgency indicators
    const urgencyWords = [
      'now',
      'right now',
      'immediately',
      'urgent',
      'emergency',
      'help me',
      'please help',
    ];
    for (const word of urgencyWords) {
      if (message.includes(word)) {
        score += 5;
      }
    }

    return Math.min(score, 100);
  }

  private getRecommendedProvider(
    trigger?: SafetyTrigger,
    riskScore?: number,
  ): ProviderType {
    if (!trigger) return ProviderType.NURSE;

    if (riskScore && riskScore >= 90) {
      return ProviderType.EMERGENCY_SERVICES;
    }

    const mentalHealthTriggers = [
      SafetyTrigger.SUICIDAL_IDEATION,
      SafetyTrigger.SELF_HARM,
    ];

    if (mentalHealthTriggers.includes(trigger)) {
      return ProviderType.PHYSICIAN; // Mental health requires MD
    }

    const emergencyTriggers = [
      SafetyTrigger.CHEST_PAIN,
      SafetyTrigger.STROKE_SYMPTOMS,
      SafetyTrigger.DIFFICULTY_BREATHING,
      SafetyTrigger.SEVERE_BLEEDING,
    ];

    if (emergencyTriggers.includes(trigger)) {
      return ProviderType.EMERGENCY_SERVICES;
    }

    return ProviderType.NURSE;
  }

  private async createSafetyAlert(
    conversationId: string,
    message: string,
    result: SafetyCheckResult,
    userId?: string,
    guestSessionId?: string,
  ): Promise<SafetyAlert> {
    const alert = this.safetyAlertRepository.create({
      conversationId,
      userId,
      guestSessionId,
      triggerType: result.trigger!,
      triggerMessage: message,
      detectedKeywords: result.detectedKeywords,
      riskScore: result.riskScore,
      recommendedProvider: result.recommendedProvider,
      safetyMessageShown: result.safetyMessage,
      status: result.requiresImmediateEscalation
        ? SafetyAlertStatus.ESCALATED
        : SafetyAlertStatus.ACTIVE,
    });

    return this.safetyAlertRepository.save(alert);
  }

  async getActiveAlerts(): Promise<SafetyAlert[]> {
    return this.safetyAlertRepository.find({
      where: [
        { status: SafetyAlertStatus.ACTIVE },
        { status: SafetyAlertStatus.ESCALATED },
      ],
      order: { createdAt: 'DESC' },
    });
  }

  async acknowledgeAlert(
    alertId: string,
    responderId: string,
  ): Promise<SafetyAlert> {
    const alert = await this.safetyAlertRepository.findOneByOrFail({
      id: alertId,
    });
    alert.status = SafetyAlertStatus.ACKNOWLEDGED;
    alert.responderId = responderId;
    alert.acknowledgedAt = new Date();
    return this.safetyAlertRepository.save(alert);
  }

  async resolveAlert(
    alertId: string,
    resolutionNotes: string,
  ): Promise<SafetyAlert> {
    const alert = await this.safetyAlertRepository.findOneByOrFail({
      id: alertId,
    });
    alert.status = SafetyAlertStatus.RESOLVED;
    alert.resolutionNotes = resolutionNotes;
    alert.resolvedAt = new Date();
    return this.safetyAlertRepository.save(alert);
  }
}
