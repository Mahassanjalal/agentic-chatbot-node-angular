/**
 * Patient consent status
 */
export enum ConsentStatus {
  PENDING = 'pending',
  GRANTED = 'granted',
  DENIED = 'denied',
  REVOKED = 'revoked',
  EXPIRED = 'expired',
}

/**
 * Follow-up status
 */
export enum FollowUpStatus {
  SCHEDULED = 'scheduled',
  PENDING_CONFIRMATION = 'pending_confirmation',
  CONFIRMED = 'confirmed',
  COMPLETED = 'completed',
  MISSED = 'missed',
  CANCELLED = 'cancelled',
  RESCHEDULED = 'rescheduled',
}

/**
 * Inquiry/concern categories in healthcare context
 */
export enum InquiryCategory {
  SYMPTOM_QUESTION = 'symptom_question',
  APPOINTMENT_REQUEST = 'appointment_request',
  INSURANCE_QUESTION = 'insurance_question',
  POLICY_QUESTION = 'policy_question',
  MEDICATION_QUESTION = 'medication_question',
  BILLING_QUESTION = 'billing_question',
  FOLLOW_UP_REQUEST = 'follow_up_request',
  GENERAL_INFORMATION = 'general_information',
  EMERGENCY = 'emergency',
}

/**
 * Safety alert status
 */
export enum SafetyAlertStatus {
  ACTIVE = 'active',
  ACKNOWLEDGED = 'acknowledged',
  ESCALATED = 'escalated',
  RESOLVED = 'resolved',
  FALSE_POSITIVE = 'false_positive',
}
