import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';
import { SafetyService } from '../../safety/safety.service';
import { TriageService } from '../../triage/triage.service';
import { AppointmentsService } from '../../appointments/appointments.service';
import { HandoffService } from '../../handoff/handoff.service';
import { ConsentService } from '../../consent/consent.service';
import { FollowUpService } from '../../follow-up/follow-up.service';
import { RagService } from '../../rag/rag.service';
import { MemoryService } from '../../memory/memory.service';
import { KnowledgeBaseService } from '../../knowledge-base/knowledge-base.service';
import {
  Role,
  HealthcareAgentType,
  TriageLevel,
  ConsentType,
} from '../../common/enums';

/**
 * Context passed to tool factories for execution
 */
export interface ToolContext {
  conversationId: string;
  messageId: string;
  userId?: string;
  guestSessionId?: string;
  role: Role;
}

/**
 * Tool metadata for filtering by agent type and role
 */
export interface HealthcareTool {
  tool: DynamicStructuredTool;
  agentType: HealthcareAgentType;
  allowedRoles: Role[];
}

/**
 * Factory for creating Safety Agent tools
 */
export function createSafetyTools(
  handoffService: HandoffService,
  getContext: () => ToolContext,
): HealthcareTool[] {
  return [
    {
      tool: new DynamicStructuredTool({
        name: 'trigger_emergency_escalation',
        description:
          'IMMEDIATELY escalate to emergency services. Use when detecting life-threatening symptoms like chest pain, difficulty breathing, stroke symptoms, or suicidal thoughts.',
        schema: z.object({
          reason: z.string().describe('Reason for emergency escalation'),
          detectedSymptoms: z
            .array(z.string())
            .optional()
            .describe('Detected emergency symptoms'),
        }),
        func: async ({ reason, detectedSymptoms }) => {
          const ctx = getContext();
          await handoffService.createHandoff({
            conversationId: ctx.conversationId,
            userId: ctx.userId,
            reason: `EMERGENCY: ${reason}`,
            agentSummary: `Emergency escalation triggered. Symptoms: ${detectedSymptoms?.join(', ') || 'N/A'}`,
          });
          return JSON.stringify({
            success: true,
            message:
              'Emergency services have been notified. Please call 911 immediately if you are experiencing a life-threatening emergency.',
            requiresHandoff: true,
          });
        },
      }),
      agentType: HealthcareAgentType.SAFETY,
      allowedRoles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    },
    {
      tool: new DynamicStructuredTool({
        name: 'escalate_to_nurse',
        description:
          'Escalate conversation to a nurse for clinical guidance when symptoms need professional assessment.',
        schema: z.object({
          reason: z.string().describe('Why nurse escalation is needed'),
          urgencyLevel: z
            .enum(['low', 'medium', 'high'])
            .optional()
            .describe('Urgency level of the escalation'),
        }),
        func: async ({ reason, urgencyLevel }) => {
          const ctx = getContext();
          await handoffService.createHandoff({
            conversationId: ctx.conversationId,
            userId: ctx.userId,
            reason: `Nurse escalation: ${reason}`,
            agentSummary: `Nurse requested. Reason: ${reason}. Urgency: ${urgencyLevel || 'not specified'}`,
          });
          return JSON.stringify({
            success: true,
            message:
              'A nurse has been notified and will reach out to you shortly.',
            requiresHandoff: true,
          });
        },
      }),
      agentType: HealthcareAgentType.SAFETY,
      allowedRoles: [Role.USER, Role.AGENT, Role.ADMIN],
    },
    {
      tool: new DynamicStructuredTool({
        name: 'escalate_to_doctor',
        description:
          'Escalate conversation to a doctor for medical questions that require physician expertise.',
        schema: z.object({
          reason: z.string().describe('Why doctor escalation is needed'),
          specialty: z
            .string()
            .optional()
            .describe('Recommended specialty if known'),
        }),
        func: async ({ reason, specialty }) => {
          const ctx = getContext();
          await handoffService.createHandoff({
            conversationId: ctx.conversationId,
            userId: ctx.userId,
            reason: `Doctor escalation: ${reason}`,
            agentSummary: `Doctor requested. Reason: ${reason}. Specialty: ${specialty || 'General'}`,
          });
          return JSON.stringify({
            success: true,
            message:
              'A doctor has been notified and will reach out to you shortly.',
            requiresHandoff: true,
          });
        },
      }),
      agentType: HealthcareAgentType.SAFETY,
      allowedRoles: [Role.USER, Role.AGENT, Role.ADMIN],
    },
  ];
}

/**
 * Factory for creating Triage Agent tools
 */
export function createTriageTools(
  triageService: TriageService,
  getContext: () => ToolContext,
): HealthcareTool[] {
  return [
    {
      tool: new DynamicStructuredTool({
        name: 'assess_symptoms',
        description:
          'Perform NON-DIAGNOSTIC symptom assessment for routing purposes only. NEVER provides diagnosis. Helps determine which department or level of care might be appropriate.',
        schema: z.object({
          symptoms: z.string().describe('Patient-reported symptoms'),
          duration: z
            .string()
            .optional()
            .describe('How long symptoms have lasted'),
          severity: z
            .number()
            .min(1)
            .max(10)
            .optional()
            .describe('Self-reported severity 1-10'),
        }),
        func: async ({ symptoms, duration, severity }) => {
          const ctx = getContext();
          const result = await triageService.assessSymptoms(
            symptoms,
            ctx.userId,
            ctx.guestSessionId,
            ctx.conversationId,
            severity,
          );
          return JSON.stringify({
            triageLevel: result.triageLevel,
            suggestedDepartment: result.suggestedDepartment,
            urgencyMessage: result.urgencyMessage,
            disclaimer: result.disclaimer,
            canScheduleAppointment: result.canScheduleAppointment,
            requiresHandoff: result.triageLevel === TriageLevel.EMERGENCY,
          });
        },
      }),
      agentType: HealthcareAgentType.TRIAGE,
      allowedRoles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    },
    {
      tool: new DynamicStructuredTool({
        name: 'recommend_department',
        description:
          'Recommend which department might be appropriate based on the primary health concern. This is routing guidance, NOT medical advice.',
        schema: z.object({
          primaryConcern: z
            .string()
            .describe('Main health concern or reason for visit'),
        }),
        func: async ({ primaryConcern }) => {
          const ctx = getContext();
          const result = await triageService.assessSymptoms(
            primaryConcern,
            ctx.userId,
            ctx.guestSessionId,
          );
          return JSON.stringify({
            suggestedDepartment: result.suggestedDepartment,
            reasoning: result.reasoning,
            disclaimer:
              'This is a routing suggestion based on your description, not medical advice. A healthcare professional will confirm the appropriate care.',
          });
        },
      }),
      agentType: HealthcareAgentType.TRIAGE,
      allowedRoles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    },
  ];
}

/**
 * Factory for creating Appointment Agent tools
 */
export function createAppointmentTools(
  appointmentsService: AppointmentsService,
  getContext: () => ToolContext,
): HealthcareTool[] {
  return [
    {
      tool: new DynamicStructuredTool({
        name: 'check_appointment_availability',
        description:
          'Check available appointment slots for a specific department.',
        schema: z.object({
          department: z
            .string()
            .describe(
              'Department name (e.g., Primary Care, Cardiology, Dermatology)',
            ),
          preferredDate: z
            .string()
            .optional()
            .describe('Preferred date in YYYY-MM-DD format'),
          preferredTime: z
            .enum(['morning', 'afternoon', 'evening'])
            .optional()
            .describe('Preferred time of day'),
        }),
        func: async ({ department, preferredDate, preferredTime }) => {
          // Return mock availability - actual slots not implemented
          const slots = ['9:00 AM', '10:30 AM', '2:00 PM', '3:30 PM'];
          return JSON.stringify({
            available: true,
            department,
            preferredDate: preferredDate || 'Next available',
            slots,
            note: 'Please call to confirm availability for specific providers.',
          });
        },
      }),
      agentType: HealthcareAgentType.APPOINTMENT,
      allowedRoles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    },
    {
      tool: new DynamicStructuredTool({
        name: 'book_appointment',
        description:
          'Book an appointment for the patient. Requires patient information and reason for visit.',
        schema: z.object({
          department: z.string().describe('Department for appointment'),
          date: z.string().describe('Appointment date'),
          time: z.string().describe('Appointment time'),
          reason: z.string().describe('Reason for visit'),
          guestName: z
            .string()
            .optional()
            .describe('Guest name (for non-logged-in users)'),
          guestPhone: z.string().optional().describe('Contact phone number'),
          guestEmail: z.string().optional().describe('Contact email'),
        }),
        func: async ({
          department,
          date,
          time,
          reason,
          guestName,
          guestPhone,
          guestEmail,
        }) => {
          const ctx = getContext();
          const result = await appointmentsService.createAppointment({
            userId: ctx.userId,
            department,
            date,
            time,
            purpose: reason,
            guestName,
            guestPhone,
            guestEmail,
          });
          if (!result.success) {
            return JSON.stringify({
              success: false,
              message: result.message,
            });
          }
          return JSON.stringify({
            success: true,
            appointmentId: result.data?.id,
            message: result.message,
            instructions:
              'Please arrive 15 minutes early and bring your ID and insurance card.',
          });
        },
      }),
      agentType: HealthcareAgentType.APPOINTMENT,
      allowedRoles: [Role.USER, Role.AGENT, Role.ADMIN],
    },
    {
      tool: new DynamicStructuredTool({
        name: 'reschedule_appointment',
        description: 'Reschedule an existing appointment to a new date/time.',
        schema: z.object({
          appointmentId: z
            .string()
            .describe('Current appointment ID or confirmation number'),
          newDate: z.string().describe('New preferred date'),
          newTime: z.string().optional().describe('New preferred time'),
        }),
        func: async ({ appointmentId, newDate, newTime }) => {
          // Cancel old and create new since reschedule not implemented
          const cancelResult = await appointmentsService.cancelAppointment(
            appointmentId,
            'Rescheduling',
          );
          if (!cancelResult.success) {
            return JSON.stringify({
              success: false,
              message:
                'Unable to reschedule. Please call our office for assistance.',
            });
          }
          return JSON.stringify({
            success: true,
            newDate,
            newTime,
            message: `Your original appointment has been cancelled. Please book a new appointment for ${newDate}${newTime ? ' at ' + newTime : ''}.`,
            note: 'Use book_appointment tool to complete the reschedule.',
          });
        },
      }),
      agentType: HealthcareAgentType.APPOINTMENT,
      allowedRoles: [Role.USER, Role.AGENT, Role.ADMIN],
    },
    {
      tool: new DynamicStructuredTool({
        name: 'cancel_appointment',
        description: 'Cancel an existing appointment.',
        schema: z.object({
          appointmentId: z
            .string()
            .describe('Appointment ID or confirmation number to cancel'),
          reason: z.string().optional().describe('Reason for cancellation'),
        }),
        func: async ({ appointmentId, reason }) => {
          const result = await appointmentsService.cancelAppointment(
            appointmentId,
            reason,
          );
          return JSON.stringify({
            success: result.success,
            message: result.success
              ? result.message || 'Your appointment has been cancelled.'
              : result.message ||
                'Unable to cancel. Please call our office for assistance.',
          });
        },
      }),
      agentType: HealthcareAgentType.APPOINTMENT,
      allowedRoles: [Role.USER, Role.AGENT, Role.ADMIN],
    },
    {
      tool: new DynamicStructuredTool({
        name: 'get_patient_appointments',
        description:
          'Retrieve the list of appointments for the current patient.',
        schema: z.object({
          status: z
            .enum(['upcoming', 'past', 'all'])
            .optional()
            .describe('Filter appointments by status'),
        }),
        func: async ({ status }) => {
          const ctx = getContext();
          if (!ctx.userId) {
            return JSON.stringify({
              success: false,
              message: 'You must be logged in to view appointments.',
              appointments: [],
            });
          }
          const result = await appointmentsService.getUserAppointments(
            ctx.userId,
          );
          return JSON.stringify({
            success: true,
            appointments: result.data || [],
            count: result.data?.length || 0,
            message: result.message,
          });
        },
      }),
      agentType: HealthcareAgentType.APPOINTMENT,
      allowedRoles: [Role.USER, Role.AGENT, Role.ADMIN],
    },
  ];
}

/**
 * Factory for creating Policy & Insurance RAG Agent tools
 */
export function createPolicyTools(
  ragService: RagService,
  knowledgeBaseService: KnowledgeBaseService,
  getContext: () => ToolContext,
): HealthcareTool[] {
  return [
    {
      tool: new DynamicStructuredTool({
        name: 'search_policies',
        description:
          'Search facility policies, procedures, patient rights, and general information.',
        schema: z.object({
          query: z
            .string()
            .describe('Policy-related question or topic to search'),
        }),
        func: async ({ query }) => {
          const ctx = getContext();
          const results = await ragService.search(query, 3);
          if (results.length === 0) {
            return JSON.stringify({
              found: false,
              message:
                'No specific policy information found. Please contact our office for assistance.',
            });
          }
          return JSON.stringify({
            found: true,
            results: results.map((r) => ({
              title: r.title,
              content: r.content,
              category: r.category,
            })),
          });
        },
      }),
      agentType: HealthcareAgentType.POLICY_INSURANCE,
      allowedRoles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    },
    {
      tool: new DynamicStructuredTool({
        name: 'search_insurance_info',
        description:
          'Search insurance-related information including accepted plans, billing, coverage, and payment options.',
        schema: z.object({
          query: z.string().describe('Insurance-related question'),
          insuranceType: z
            .string()
            .optional()
            .describe('Specific insurance type if known'),
        }),
        func: async ({ query, insuranceType }) => {
          const ctx = getContext();
          const searchQuery = insuranceType
            ? `${insuranceType} ${query}`
            : query;
          const results = await ragService.search(searchQuery, 3);
          const rulesResult =
            await knowledgeBaseService.getRulesByCategory('insurance');
          return JSON.stringify({
            found: results.length > 0 || rulesResult.success,
            results: results.map((r) => ({
              title: r.title,
              content: r.content,
            })),
            additionalInfo: rulesResult.results,
          });
        },
      }),
      agentType: HealthcareAgentType.POLICY_INSURANCE,
      allowedRoles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    },
    {
      tool: new DynamicStructuredTool({
        name: 'get_facility_hours',
        description:
          'Get operating hours for the facility or specific departments.',
        schema: z.object({
          department: z
            .string()
            .optional()
            .describe('Specific department to get hours for'),
        }),
        func: async ({ department }) => {
          const ctx = getContext();
          const results =
            await knowledgeBaseService.getRulesByCategory('facility');
          const hoursInfo = results.results?.find(
            (r: any) =>
              r.title.toLowerCase().includes('hour') ||
              r.content.toLowerCase().includes('hours'),
          );
          return JSON.stringify({
            department: department || 'Main Facility',
            hours:
              hoursInfo?.content ||
              'Monday-Friday 8:00 AM - 6:00 PM, Saturday 9:00 AM - 1:00 PM',
            note: 'Hours may vary by department. Emergency Department is open 24/7.',
          });
        },
      }),
      agentType: HealthcareAgentType.POLICY_INSURANCE,
      allowedRoles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    },
    {
      tool: new DynamicStructuredTool({
        name: 'get_contact_info',
        description:
          'Get contact information for the facility or specific departments.',
        schema: z.object({
          department: z
            .string()
            .optional()
            .describe('Specific department to get contact info for'),
        }),
        func: async ({ department }) => {
          const ctx = getContext();
          const results =
            await knowledgeBaseService.getRulesByCategory('facility');
          return JSON.stringify({
            mainLine: '1-800-HEALTH-1',
            emergencyLine: '911',
            nurseHotline: '1-800-HEALTH-3',
            appointmentLine: '1-800-HEALTH-2',
            billingLine: '1-800-HEALTH-4',
            department: department,
            note: 'For emergencies, please call 911 or go to your nearest emergency room.',
          });
        },
      }),
      agentType: HealthcareAgentType.POLICY_INSURANCE,
      allowedRoles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    },
  ];
}

/**
 * Factory for creating Follow-up Agent tools
 */
export function createFollowUpTools(
  followUpService: FollowUpService,
  getContext: () => ToolContext,
): HealthcareTool[] {
  return [
    {
      tool: new DynamicStructuredTool({
        name: 'create_follow_up',
        description:
          'Create a follow-up reminder for the patient for care continuity.',
        schema: z.object({
          purpose: z.string().describe('Purpose of the follow-up'),
          scheduledDate: z
            .string()
            .optional()
            .describe('When to follow up (YYYY-MM-DD)'),
          contactMethod: z
            .enum(['phone', 'email', 'sms', 'portal'])
            .optional()
            .describe('Preferred contact method'),
        }),
        func: async ({ purpose, scheduledDate, contactMethod }) => {
          const ctx = getContext();
          if (!ctx.userId) {
            return JSON.stringify({
              success: false,
              message: 'You must be logged in to create follow-ups.',
            });
          }
          const followUp = await followUpService.createFollowUp({
            userId: ctx.userId,
            purpose,
            scheduledDate: scheduledDate
              ? new Date(scheduledDate)
              : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // Default 1 week
            preferredContactMethod: contactMethod || 'portal',
          });
          return JSON.stringify({
            success: true,
            referenceNumber: followUp.referenceNumber,
            message: `Follow-up scheduled${scheduledDate ? ' for ' + scheduledDate : ''}. Reference: ${followUp.referenceNumber}`,
          });
        },
      }),
      agentType: HealthcareAgentType.FOLLOW_UP,
      allowedRoles: [Role.USER, Role.AGENT, Role.ADMIN],
    },
    {
      tool: new DynamicStructuredTool({
        name: 'get_follow_ups',
        description:
          "Get the patient's follow-up history and pending reminders.",
        schema: z.object({
          status: z
            .enum(['pending', 'completed', 'cancelled', 'all'])
            .optional()
            .describe('Filter by status'),
        }),
        func: async ({ status }) => {
          const ctx = getContext();
          if (!ctx.userId) {
            return JSON.stringify({
              success: false,
              message: 'You must be logged in to view follow-ups.',
              followUps: [],
            });
          }
          const followUps = await followUpService.getPatientFollowUps(
            ctx.userId,
            status,
          );
          return JSON.stringify({
            success: true,
            followUps: followUps.map((f) => ({
              referenceNumber: f.referenceNumber,
              purpose: f.purpose,
              scheduledDate: f.scheduledDate,
              status: f.status,
            })),
            count: followUps.length,
          });
        },
      }),
      agentType: HealthcareAgentType.FOLLOW_UP,
      allowedRoles: [Role.USER, Role.AGENT, Role.ADMIN],
    },
    {
      tool: new DynamicStructuredTool({
        name: 'update_follow_up',
        description: 'Update the status or details of an existing follow-up.',
        schema: z.object({
          referenceNumber: z.string().describe('Follow-up reference number'),
          status: z
            .enum(['completed', 'cancelled', 'rescheduled'])
            .describe('New status'),
          notes: z.string().optional().describe('Additional notes'),
        }),
        func: async ({ referenceNumber, status, notes }) => {
          const result = await followUpService.updateStatus(
            referenceNumber,
            status,
            notes,
          );
          return JSON.stringify({
            success: !!result,
            message: result
              ? `Follow-up ${referenceNumber} has been updated to ${status}.`
              : 'Unable to update follow-up. Please verify the reference number.',
          });
        },
      }),
      agentType: HealthcareAgentType.FOLLOW_UP,
      allowedRoles: [Role.USER, Role.AGENT, Role.ADMIN],
    },
  ];
}

/**
 * Factory for creating Router/General Agent tools (consent, memory)
 */
export function createRouterTools(
  consentService: ConsentService,
  memoryService: MemoryService,
  getContext: () => ToolContext,
): HealthcareTool[] {
  return [
    {
      tool: new DynamicStructuredTool({
        name: 'request_consent',
        description:
          'Request patient consent for storing personal preferences or health information.',
        schema: z.object({
          consentType: z
            .enum([
              'preferences',
              'visit_history',
              'health_data',
              'communications',
              'all',
            ])
            .describe('Type of consent being requested'),
        }),
        func: async ({ consentType }) => {
          const ctx = getContext();
          const consentText = await consentService.getConsentText(
            consentType as ConsentType,
          );
          return JSON.stringify({
            consentType,
            consentText,
            message:
              'Please confirm if you agree to the above consent to proceed.',
            requiresUserConfirmation: true,
          });
        },
      }),
      agentType: HealthcareAgentType.ROUTER,
      allowedRoles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    },
    {
      tool: new DynamicStructuredTool({
        name: 'check_consent',
        description: 'Check if the patient has given specific consent.',
        schema: z.object({
          consentType: z
            .enum([
              'preferences',
              'visit_history',
              'health_data',
              'communications',
              'all',
            ])
            .describe('Type of consent to check'),
        }),
        func: async ({ consentType }) => {
          const ctx = getContext();
          const hasConsent = await consentService.hasConsent(
            consentType as ConsentType,
            ctx.userId,
          );
          return JSON.stringify({
            consentType,
            hasConsent,
            message: hasConsent
              ? `Patient has consented to ${consentType}.`
              : `Patient has not consented to ${consentType}. Please request consent before proceeding.`,
          });
        },
      }),
      agentType: HealthcareAgentType.ROUTER,
      allowedRoles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    },
    {
      tool: new DynamicStructuredTool({
        name: 'remember_patient_preference',
        description:
          'Store a patient preference (requires prior consent). Use for preferred contact times, communication preferences, etc.',
        schema: z.object({
          preferenceKey: z
            .string()
            .describe(
              'Preference name (e.g., preferred_contact_time, preferred_pharmacy)',
            ),
          preferenceValue: z.string().describe('Preference value'),
        }),
        func: async ({ preferenceKey, preferenceValue }) => {
          const ctx = getContext();
          if (!ctx.userId) {
            return JSON.stringify({
              success: false,
              message:
                'Cannot store preferences for guest users. Please sign in.',
            });
          }
          const hasConsent = await consentService.hasConsent(
            ConsentType.PREFERENCES,
            ctx.userId,
          );
          if (!hasConsent) {
            return JSON.stringify({
              success: false,
              message:
                'Patient consent required before storing preferences. Please request consent first.',
              requiresConsent: true,
            });
          }
          await memoryService.saveLongTermMemory(
            ctx.userId,
            preferenceKey,
            preferenceValue,
            'preference',
          );
          return JSON.stringify({
            success: true,
            message: `Preference "${preferenceKey}" has been saved.`,
          });
        },
      }),
      agentType: HealthcareAgentType.ROUTER,
      allowedRoles: [Role.USER, Role.AGENT, Role.ADMIN],
    },
    {
      tool: new DynamicStructuredTool({
        name: 'recall_patient_preferences',
        description: 'Retrieve stored patient preferences.',
        schema: z.object({}),
        func: async () => {
          const ctx = getContext();
          if (!ctx.userId) {
            return JSON.stringify({
              success: false,
              message: 'No preferences stored for guest users.',
              preferences: {},
            });
          }
          const preferences = await memoryService.getLongTermMemory(ctx.userId);
          // Filter to only preference category
          const filtered: Record<string, any> = {};
          for (const [key, value] of Object.entries(preferences)) {
            if (value.category === 'preference') {
              filtered[key] = value;
            }
          }
          return JSON.stringify({
            success: true,
            preferences: filtered,
          });
        },
      }),
      agentType: HealthcareAgentType.ROUTER,
      allowedRoles: [Role.USER, Role.AGENT, Role.ADMIN],
    },
  ];
}

/**
 * Create all healthcare tools with injected services
 */
export function createAllHealthcareTools(
  services: {
    handoffService: HandoffService;
    triageService: TriageService;
    appointmentsService: AppointmentsService;
    ragService: RagService;
    knowledgeBaseService: KnowledgeBaseService;
    followUpService: FollowUpService;
    consentService: ConsentService;
    memoryService: MemoryService;
  },
  getContext: () => ToolContext,
): HealthcareTool[] {
  return [
    ...createSafetyTools(services.handoffService, getContext),
    ...createTriageTools(services.triageService, getContext),
    ...createAppointmentTools(services.appointmentsService, getContext),
    ...createPolicyTools(
      services.ragService,
      services.knowledgeBaseService,
      getContext,
    ),
    ...createFollowUpTools(services.followUpService, getContext),
    ...createRouterTools(
      services.consentService,
      services.memoryService,
      getContext,
    ),
  ];
}

/**
 * Filter tools by agent type and user role
 */
export function filterToolsForAgent(
  tools: HealthcareTool[],
  agentType: HealthcareAgentType,
  role: Role,
): DynamicStructuredTool[] {
  return tools
    .filter((t) => {
      const isForAgent =
        t.agentType === agentType || t.agentType === HealthcareAgentType.ROUTER;
      const hasPermission = t.allowedRoles.includes(role);
      return isForAgent && hasPermission;
    })
    .map((t) => t.tool);
}

/**
 * Get tool by name
 */
export function getToolByName(
  tools: HealthcareTool[],
  name: string,
): HealthcareTool | undefined {
  return tools.find((t) => t.tool.name === name);
}
