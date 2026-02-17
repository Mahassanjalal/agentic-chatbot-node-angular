/**
 * Triage urgency levels for symptom assessment
 * Based on Emergency Severity Index (ESI) principles
 */
export enum TriageLevel {
  /** Life-threatening - Immediate escalation required */
  EMERGENCY = 'emergency',
  /** Urgent - Needs attention within 1 hour */
  URGENT = 'urgent',
  /** Semi-urgent - Can wait 2-4 hours */
  SEMI_URGENT = 'semi_urgent',
  /** Non-urgent - Can be scheduled */
  NON_URGENT = 'non_urgent',
  /** Informational - General questions only */
  INFORMATIONAL = 'informational',
}

/**
 * Safety escalation triggers - conditions requiring immediate human handoff
 */
export enum SafetyTrigger {
  CHEST_PAIN = 'chest_pain',
  DIFFICULTY_BREATHING = 'difficulty_breathing',
  SEVERE_BLEEDING = 'severe_bleeding',
  LOSS_OF_CONSCIOUSNESS = 'loss_of_consciousness',
  STROKE_SYMPTOMS = 'stroke_symptoms',
  SUICIDAL_IDEATION = 'suicidal_ideation',
  SELF_HARM = 'self_harm',
  SEVERE_ALLERGIC_REACTION = 'severe_allergic_reaction',
  PREGNANCY_EMERGENCY = 'pregnancy_emergency',
  PEDIATRIC_EMERGENCY = 'pediatric_emergency',
  UNKNOWN_HIGH_RISK = 'unknown_high_risk',
}

/**
 * Agent types in the healthcare system
 */
export enum HealthcareAgentType {
  TRIAGE = 'triage_agent',
  APPOINTMENT = 'appointment_agent',
  POLICY_INSURANCE = 'policy_insurance_agent',
  FOLLOW_UP = 'follow_up_agent',
  SAFETY = 'safety_agent',
  ROUTER = 'router_agent',
}

/**
 * Consent types for HIPAA-compliant data handling
 */
export enum ConsentType {
  /** Basic data storage consent */
  DATA_STORAGE = 'data_storage',
  /** Consent to store symptom history */
  SYMPTOM_HISTORY = 'symptom_history',
  /** Consent to store visit history */
  VISIT_HISTORY = 'visit_history',
  /** Consent to store preferences */
  PREFERENCES = 'preferences',
  /** Consent to contact for follow-ups */
  FOLLOW_UP_CONTACT = 'follow_up_contact',
}

/**
 * Healthcare department types
 */
export enum Department {
  GENERAL_PRACTICE = 'general_practice',
  INTERNAL_MEDICINE = 'internal_medicine',
  PEDIATRICS = 'pediatrics',
  OBSTETRICS_GYNECOLOGY = 'obstetrics_gynecology',
  CARDIOLOGY = 'cardiology',
  DERMATOLOGY = 'dermatology',
  ORTHOPEDICS = 'orthopedics',
  NEUROLOGY = 'neurology',
  PSYCHIATRY = 'psychiatry',
  URGENT_CARE = 'urgent_care',
  EMERGENCY = 'emergency',
  NURSING = 'nursing',
}

/**
 * Provider types for escalation
 */
export enum ProviderType {
  NURSE = 'nurse',
  NURSE_PRACTITIONER = 'nurse_practitioner',
  PHYSICIAN_ASSISTANT = 'physician_assistant',
  PHYSICIAN = 'physician',
  SPECIALIST = 'specialist',
  EMERGENCY_SERVICES = 'emergency_services',
}
