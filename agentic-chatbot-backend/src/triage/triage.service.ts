import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SymptomAssessment } from './entities/symptom-assessment.entity';
import { TriageLevel, Department } from '../common/enums';

/**
 * NON-DIAGNOSTIC symptom routing guidelines
 * These are for ROUTING purposes only, NOT medical diagnosis
 */
const SYMPTOM_ROUTING_GUIDELINES = {
  // Symptoms suggesting urgent care
  urgentCare: [
    'fever over 102',
    'high fever',
    'persistent vomiting',
    'dehydration',
    'minor fracture',
    'sprain',
    'minor cut',
    'mild allergic reaction',
    'ear pain',
    'urinary symptoms',
    'mild abdominal pain',
  ],

  // Symptoms for general practice
  generalPractice: [
    'cold symptoms',
    'cough',
    'runny nose',
    'sore throat',
    'headache',
    'fatigue',
    'skin rash',
    'minor aches',
    'insomnia',
    'anxiety',
    'checkup',
    'vaccination',
    'routine visit',
    'follow-up',
  ],

  // Mental health indicators
  mentalHealth: [
    'anxiety',
    'depression',
    'stress',
    'panic',
    'sleep problems',
    'mood changes',
    'overwhelmed',
    'mental health',
  ],

  // Cardiology indicators
  cardiology: [
    'heart palpitations',
    'irregular heartbeat',
    'high blood pressure',
    'cholesterol',
    'heart condition',
    'cardiac',
  ],

  // Dermatology
  dermatology: [
    'skin rash',
    'acne',
    'eczema',
    'psoriasis',
    'mole',
    'skin growth',
    'itching',
    'hives',
  ],

  // Orthopedics
  orthopedics: [
    'joint pain',
    'back pain',
    'knee pain',
    'shoulder pain',
    'arthritis',
    'sports injury',
    'muscle strain',
  ],

  // OB/GYN
  obgyn: [
    'pregnancy',
    'prenatal',
    'menstrual',
    'period problems',
    'pap smear',
    'contraception',
    'fertility',
  ],

  // Pediatrics
  pediatrics: ['child', 'baby', 'infant', 'toddler', 'pediatric', 'kid'],
};

const TRIAGE_DISCLAIMER = `
⚠️ **IMPORTANT DISCLAIMER**

This is NOT a medical diagnosis. This assessment is provided solely to help route you to the appropriate care team. 

**Always consult a healthcare professional** for proper medical evaluation. If you're experiencing a medical emergency, please call 911 or go to your nearest emergency room immediately.
`;

export interface TriageResult {
  triageLevel: TriageLevel;
  suggestedDepartment: Department;
  reasoning: string;
  extractedSymptoms: string[];
  disclaimer: string;
  canScheduleAppointment: boolean;
  urgencyMessage: string;
}

@Injectable()
export class TriageService {
  private readonly logger = new Logger(TriageService.name);

  constructor(
    @InjectRepository(SymptomAssessment)
    private readonly assessmentRepository: Repository<SymptomAssessment>,
  ) {}

  /**
   * Perform NON-DIAGNOSTIC symptom routing
   * This NEVER provides medical diagnosis
   */
  async assessSymptoms(
    symptomDescription: string,
    userId?: string,
    guestSessionId?: string,
    conversationId?: string,
    selfReportedSeverity?: number,
  ): Promise<TriageResult> {
    const normalizedDescription = symptomDescription.toLowerCase();
    const extractedSymptoms = this.extractSymptoms(normalizedDescription);

    // Determine routing (NOT diagnosis)
    const department = this.determineDepartment(
      normalizedDescription,
      extractedSymptoms,
    );
    const triageLevel = this.determineTriageLevel(
      normalizedDescription,
      selfReportedSeverity,
    );

    const result: TriageResult = {
      triageLevel,
      suggestedDepartment: department,
      reasoning: this.generateRoutingReasoning(department, triageLevel),
      extractedSymptoms,
      disclaimer: TRIAGE_DISCLAIMER,
      canScheduleAppointment:
        triageLevel !== TriageLevel.EMERGENCY &&
        triageLevel !== TriageLevel.URGENT,
      urgencyMessage: this.getUrgencyMessage(triageLevel),
    };

    // Save assessment if consent given (would check in real implementation)
    if (conversationId) {
      await this.saveAssessment(
        symptomDescription,
        result,
        userId,
        guestSessionId,
        conversationId,
        selfReportedSeverity,
      );
    }

    return result;
  }

  private extractSymptoms(description: string): string[] {
    const allSymptoms: string[] = [];

    for (const symptoms of Object.values(SYMPTOM_ROUTING_GUIDELINES)) {
      for (const symptom of symptoms) {
        if (description.includes(symptom)) {
          allSymptoms.push(symptom);
        }
      }
    }

    return [...new Set(allSymptoms)];
  }

  private determineDepartment(
    description: string,
    extractedSymptoms: string[],
  ): Department {
    // Check for specific department indicators
    for (const symptom of extractedSymptoms) {
      if (SYMPTOM_ROUTING_GUIDELINES.pediatrics.includes(symptom)) {
        return Department.PEDIATRICS;
      }
      if (SYMPTOM_ROUTING_GUIDELINES.mentalHealth.includes(symptom)) {
        return Department.PSYCHIATRY;
      }
      if (SYMPTOM_ROUTING_GUIDELINES.cardiology.includes(symptom)) {
        return Department.CARDIOLOGY;
      }
      if (SYMPTOM_ROUTING_GUIDELINES.dermatology.includes(symptom)) {
        return Department.DERMATOLOGY;
      }
      if (SYMPTOM_ROUTING_GUIDELINES.orthopedics.includes(symptom)) {
        return Department.ORTHOPEDICS;
      }
      if (SYMPTOM_ROUTING_GUIDELINES.obgyn.includes(symptom)) {
        return Department.OBSTETRICS_GYNECOLOGY;
      }
      if (SYMPTOM_ROUTING_GUIDELINES.urgentCare.includes(symptom)) {
        return Department.URGENT_CARE;
      }
    }

    return Department.GENERAL_PRACTICE;
  }

  private determineTriageLevel(
    description: string,
    selfReportedSeverity?: number,
  ): TriageLevel {
    // High self-reported severity
    if (selfReportedSeverity && selfReportedSeverity >= 8) {
      return TriageLevel.URGENT;
    }

    // Check for urgency indicators
    const urgentIndicators = [
      'severe',
      'intense',
      'unbearable',
      'worst ever',
      'getting worse',
      "can't function",
      'very worried',
      'days now',
      'not improving',
    ];

    for (const indicator of urgentIndicators) {
      if (description.includes(indicator)) {
        return TriageLevel.SEMI_URGENT;
      }
    }

    // Check for non-urgent indicators
    const nonUrgentIndicators = [
      'mild',
      'slight',
      'minor',
      'occasional',
      'sometimes',
      'checkup',
      'routine',
      'just wanted to ask',
      'curious about',
    ];

    for (const indicator of nonUrgentIndicators) {
      if (description.includes(indicator)) {
        return TriageLevel.NON_URGENT;
      }
    }

    // General questions
    const infoIndicators = [
      'question about',
      'wondering',
      'what is',
      'how do i',
      'information',
      'policy',
      'insurance',
      'schedule',
      'appointment',
      'hours',
    ];

    for (const indicator of infoIndicators) {
      if (description.includes(indicator)) {
        return TriageLevel.INFORMATIONAL;
      }
    }

    // Default to non-urgent
    return TriageLevel.NON_URGENT;
  }

  private generateRoutingReasoning(
    department: Department,
    triageLevel: TriageLevel,
  ): string {
    return `Based on the symptoms described, this inquiry has been routed to ${department.replace(/_/g, ' ')} department with ${triageLevel} priority. This routing is for administrative purposes only and does not constitute medical advice.`;
  }

  private getUrgencyMessage(triageLevel: TriageLevel): string {
    switch (triageLevel) {
      case TriageLevel.EMERGENCY:
        return '🚨 This requires IMMEDIATE medical attention. Please call 911 or go to the emergency room.';
      case TriageLevel.URGENT:
        return '⚠️ This should be addressed within the next few hours. Please contact our urgent care line or visit an urgent care facility.';
      case TriageLevel.SEMI_URGENT:
        return '📋 This should be seen within 1-2 days. We recommend scheduling an appointment soon.';
      case TriageLevel.NON_URGENT:
        return '📅 This can be addressed at your convenience. Feel free to schedule a routine appointment.';
      case TriageLevel.INFORMATIONAL:
        return 'ℹ️ This appears to be an informational inquiry. I can help answer your questions or schedule an appointment if needed.';
      default:
        return '';
    }
  }

  private async saveAssessment(
    symptomDescription: string,
    result: TriageResult,
    userId?: string,
    guestSessionId?: string,
    conversationId?: string,
    selfReportedSeverity?: number,
  ): Promise<SymptomAssessment> {
    const assessment = this.assessmentRepository.create({
      userId,
      guestSessionId,
      conversationId: conversationId!,
      symptomDescription,
      extractedSymptoms: result.extractedSymptoms,
      selfReportedSeverity,
      triageLevel: result.triageLevel,
      triageReasoning: result.reasoning,
      recommendedAction: result.urgencyMessage,
      consentGiven: true, // Would verify in production
    });

    return this.assessmentRepository.save(assessment);
  }

  async getPatientAssessments(
    userId: string,
    limit = 10,
  ): Promise<SymptomAssessment[]> {
    return this.assessmentRepository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }
}
