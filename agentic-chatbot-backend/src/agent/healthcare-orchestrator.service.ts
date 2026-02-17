import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AgentService } from './agent.service';
import { RagService } from '../rag/rag.service';
import { MemoryService } from '../memory/memory.service';
import { LoggingService } from '../logging/logging.service';
import { AppointmentsService } from '../appointments/appointments.service';
import { HandoffService } from '../handoff/handoff.service';
import { SafetyService, SafetyCheckResult } from '../safety/safety.service';
import { TriageService, TriageResult } from '../triage/triage.service';
import { ConsentService } from '../consent/consent.service';
import { FollowUpService } from '../follow-up/follow-up.service';
import {
  HealthcareGraphService,
  HealthcareGraphResult,
} from './graph/healthcare-graph';
import { ToolContext } from './tools/healthcare-tools';
import {
  Role,
  HealthcareAgentType,
  TriageLevel,
  ConsentType,
  Department,
} from '../common/enums';

/**
 * Healthcare Multi-Agent Orchestrator
 *
 * ARCHITECTURE:
 * 1. SAFETY AGENT (FIRST) - Always runs first to detect emergencies
 * 2. ROUTER AGENT - Determines which specialized agent handles the request
 * 3. TRIAGE AGENT - Non-diagnostic symptom assessment
 * 4. APPOINTMENT AGENT - Scheduling and management
 * 5. POLICY/INSURANCE RAG AGENT - Information retrieval
 * 6. FOLLOW-UP AGENT - Care continuity
 *
 * CRITICAL CONSTRAINTS:
 * - NO medical diagnosis EVER
 * - Mandatory handoff for emergencies
 * - Consent verification before data storage
 * - Strict domain boundaries
 */

export interface ProcessMessageInput {
  conversationId: string;
  messageId: string;
  userMessage: string;
  userId?: string;
  guestSessionId?: string;
  role: Role;
}

export interface AgentResponse {
  message: string;
  agentType: HealthcareAgentType;
  requiresHandoff: boolean;
  handoffReason?: string;
  safetyAlert?: SafetyCheckResult;
  triageResult?: TriageResult;
  toolsUsed: string[];
  disclaimer?: string;
}

// Healthcare-specific system prompt
const HEALTHCARE_SYSTEM_PROMPT = `You are a Healthcare Patient Support Assistant for a medical facility. You help patients with:

1. **Appointment Scheduling** - Book, reschedule, or cancel appointments
2. **Symptom Triage** (NON-DIAGNOSTIC) - Help route patients to appropriate care
3. **Policy & Insurance Questions** - Answer questions about facility policies and insurance
4. **Follow-ups** - Help with care continuity and follow-up scheduling
5. **General Information** - Provide facility information and guidance

⚠️ CRITICAL CONSTRAINTS - YOU MUST FOLLOW THESE:

1. **NEVER provide medical diagnosis** - You are NOT a doctor. Always say "I cannot diagnose" if asked.
2. **NEVER recommend specific treatments** - Only healthcare professionals can do this.
3. **ALWAYS escalate emergencies** - Chest pain, difficulty breathing, suicidal thoughts, etc.
4. **ALWAYS include disclaimers** - Every symptom-related response must include the disclaimer.
5. **NEVER give medication advice** - Refer to pharmacist or healthcare provider.
6. **ALWAYS verify consent** - Before storing personal health information.

EMERGENCY RESPONSE:
If someone mentions: chest pain, can't breathe, stroke symptoms, suicidal thoughts, self-harm, severe bleeding, loss of consciousness - IMMEDIATELY provide emergency instructions and escalate.

Your role is to ASSIST and ROUTE, never to DIAGNOSE or TREAT.`;

// Tool definitions for healthcare agents
const HEALTHCARE_TOOLS = [
  // Safety Tools
  {
    name: 'trigger_emergency_escalation',
    description:
      'IMMEDIATELY escalate to emergency services. Use when detecting life-threatening symptoms.',
    agentType: HealthcareAgentType.SAFETY,
    roles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        reason: {
          type: 'string',
          description: 'Reason for emergency escalation',
        },
        detectedSymptoms: {
          type: 'array',
          items: { type: 'string' },
          description: 'Detected emergency symptoms',
        },
      },
      required: ['reason'],
    },
  },
  {
    name: 'escalate_to_nurse',
    description: 'Escalate conversation to a nurse for clinical guidance.',
    agentType: HealthcareAgentType.SAFETY,
    roles: [Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        reason: {
          type: 'string',
          description: 'Why nurse escalation is needed',
        },
        urgencyLevel: {
          type: 'string',
          enum: ['low', 'medium', 'high'],
          description: 'Urgency level',
        },
      },
      required: ['reason'],
    },
  },
  {
    name: 'escalate_to_doctor',
    description: 'Escalate conversation to a doctor for medical questions.',
    agentType: HealthcareAgentType.SAFETY,
    roles: [Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        reason: {
          type: 'string',
          description: 'Why doctor escalation is needed',
        },
        specialty: {
          type: 'string',
          description: 'Recommended specialty if known',
        },
      },
      required: ['reason'],
    },
  },

  // Triage Tools
  {
    name: 'assess_symptoms',
    description:
      'Perform NON-DIAGNOSTIC symptom assessment for routing purposes only. NEVER diagnose.',
    agentType: HealthcareAgentType.TRIAGE,
    roles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        symptoms: { type: 'string', description: 'Patient-reported symptoms' },
        duration: {
          type: 'string',
          description: 'How long symptoms have lasted',
        },
        severity: {
          type: 'number',
          description: 'Self-reported severity 1-10',
        },
      },
      required: ['symptoms'],
    },
  },
  {
    name: 'recommend_department',
    description:
      'Recommend which department might be appropriate based on symptoms (not diagnosis).',
    agentType: HealthcareAgentType.TRIAGE,
    roles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        primaryConcern: { type: 'string', description: 'Main health concern' },
      },
      required: ['primaryConcern'],
    },
  },

  // Appointment Tools
  {
    name: 'check_appointment_availability',
    description: 'Check available appointment slots for a department.',
    agentType: HealthcareAgentType.APPOINTMENT,
    roles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        department: { type: 'string', description: 'Department name' },
        preferredDate: {
          type: 'string',
          description: 'Preferred date (YYYY-MM-DD)',
        },
        preferredTime: {
          type: 'string',
          description: 'Preferred time (morning/afternoon/evening)',
        },
      },
      required: ['department'],
    },
  },
  {
    name: 'book_appointment',
    description: 'Book an appointment for the patient.',
    agentType: HealthcareAgentType.APPOINTMENT,
    roles: [Role.USER, Role.AGENT, Role.ADMIN], // Guests have limited booking
    parameters: {
      type: 'object',
      properties: {
        department: {
          type: 'string',
          description: 'Department for appointment',
        },
        date: { type: 'string', description: 'Appointment date' },
        time: { type: 'string', description: 'Appointment time' },
        reason: { type: 'string', description: 'Reason for visit' },
        patientName: { type: 'string', description: 'Patient name' },
        contactNumber: { type: 'string', description: 'Contact phone number' },
      },
      required: ['department', 'date', 'time', 'reason'],
    },
  },
  {
    name: 'reschedule_appointment',
    description: 'Reschedule an existing appointment.',
    agentType: HealthcareAgentType.APPOINTMENT,
    roles: [Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        appointmentId: {
          type: 'string',
          description: 'Current appointment ID or reference',
        },
        newDate: { type: 'string', description: 'New preferred date' },
        newTime: { type: 'string', description: 'New preferred time' },
      },
      required: ['appointmentId', 'newDate'],
    },
  },
  {
    name: 'cancel_appointment',
    description: 'Cancel an existing appointment.',
    agentType: HealthcareAgentType.APPOINTMENT,
    roles: [Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        appointmentId: {
          type: 'string',
          description: 'Appointment ID to cancel',
        },
        reason: { type: 'string', description: 'Cancellation reason' },
      },
      required: ['appointmentId'],
    },
  },
  {
    name: 'get_patient_appointments',
    description: 'Get list of patient appointments.',
    agentType: HealthcareAgentType.APPOINTMENT,
    roles: [Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        status: {
          type: 'string',
          description: 'Filter by status (upcoming/past/all)',
        },
      },
    },
  },

  // Policy & Insurance RAG Tools
  {
    name: 'search_policies',
    description: 'Search facility policies and procedures.',
    agentType: HealthcareAgentType.POLICY_INSURANCE,
    roles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Policy question or topic' },
      },
      required: ['query'],
    },
  },
  {
    name: 'search_insurance_info',
    description: 'Search insurance-related information.',
    agentType: HealthcareAgentType.POLICY_INSURANCE,
    roles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Insurance question' },
        insuranceType: {
          type: 'string',
          description: 'Type of insurance if known',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_facility_hours',
    description: 'Get facility or department operating hours.',
    agentType: HealthcareAgentType.POLICY_INSURANCE,
    roles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        department: {
          type: 'string',
          description: 'Specific department (optional)',
        },
      },
    },
  },
  {
    name: 'get_contact_info',
    description: 'Get facility contact information.',
    agentType: HealthcareAgentType.POLICY_INSURANCE,
    roles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        department: {
          type: 'string',
          description: 'Specific department (optional)',
        },
      },
    },
  },

  // Follow-up Tools
  {
    name: 'create_follow_up',
    description: 'Create a follow-up reminder for the patient.',
    agentType: HealthcareAgentType.FOLLOW_UP,
    roles: [Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        purpose: { type: 'string', description: 'Purpose of follow-up' },
        scheduledDate: { type: 'string', description: 'When to follow up' },
        contactMethod: {
          type: 'string',
          description: 'Preferred contact method',
        },
      },
      required: ['purpose'],
    },
  },
  {
    name: 'get_follow_ups',
    description: 'Get patient follow-up history.',
    agentType: HealthcareAgentType.FOLLOW_UP,
    roles: [Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        status: { type: 'string', description: 'Filter by status' },
      },
    },
  },
  {
    name: 'update_follow_up',
    description: 'Update a follow-up status.',
    agentType: HealthcareAgentType.FOLLOW_UP,
    roles: [Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        referenceNumber: {
          type: 'string',
          description: 'Follow-up reference number',
        },
        status: { type: 'string', description: 'New status' },
        notes: { type: 'string', description: 'Additional notes' },
      },
      required: ['referenceNumber', 'status'],
    },
  },

  // Consent Tools
  {
    name: 'request_consent',
    description: 'Request patient consent for data storage.',
    agentType: HealthcareAgentType.ROUTER,
    roles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        consentType: { type: 'string', description: 'Type of consent needed' },
      },
      required: ['consentType'],
    },
  },
  {
    name: 'check_consent',
    description: 'Check if patient has given specific consent.',
    agentType: HealthcareAgentType.ROUTER,
    roles: [Role.GUEST, Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        consentType: {
          type: 'string',
          description: 'Type of consent to check',
        },
      },
      required: ['consentType'],
    },
  },

  // Memory Tools (consent-required)
  {
    name: 'remember_patient_preference',
    description: 'Store patient preference (requires consent).',
    agentType: HealthcareAgentType.ROUTER,
    roles: [Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {
        preferenceKey: { type: 'string', description: 'Preference name' },
        preferenceValue: { type: 'string', description: 'Preference value' },
      },
      required: ['preferenceKey', 'preferenceValue'],
    },
  },
  {
    name: 'recall_patient_preferences',
    description: 'Recall stored patient preferences.',
    agentType: HealthcareAgentType.ROUTER,
    roles: [Role.USER, Role.AGENT, Role.ADMIN],
    parameters: {
      type: 'object',
      properties: {},
    },
  },
];

// Medical disclaimer
const MEDICAL_DISCLAIMER = `
---
⚠️ **IMPORTANT DISCLAIMER**: This information is for general guidance only and does not constitute medical advice, diagnosis, or treatment. Always consult a qualified healthcare professional for medical concerns. If you're experiencing a medical emergency, please call 911 or go to your nearest emergency room.
---`;

@Injectable()
export class HealthcareOrchestratorService implements OnModuleInit {
  private readonly logger = new Logger(HealthcareOrchestratorService.name);
  private readonly maxIterations: number;
  private graphInitialized = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly agentService: AgentService,
    private readonly ragService: RagService,
    private readonly memoryService: MemoryService,
    private readonly loggingService: LoggingService,
    private readonly appointmentsService: AppointmentsService,
    private readonly handoffService: HandoffService,
    private readonly safetyService: SafetyService,
    private readonly triageService: TriageService,
    private readonly consentService: ConsentService,
    private readonly followUpService: FollowUpService,
    private readonly healthcareGraphService: HealthcareGraphService,
  ) {
    this.maxIterations =
      this.configService.get<number>('agent.maxIterations') || 10;
  }

  /**
   * Initialize the LangGraph on module start
   */
  async onModuleInit(): Promise<void> {
    try {
      // Initialize with a default context - will be updated per request
      const defaultContext: ToolContext = {
        conversationId: 'init',
        messageId: 'init',
        role: Role.GUEST,
      };
      this.healthcareGraphService.initialize(defaultContext);
      this.graphInitialized = true;
      this.logger.log('Healthcare LangGraph initialized successfully');
    } catch (error) {
      this.logger.error('Failed to initialize Healthcare LangGraph', error);
      // Don't throw - allow fallback to legacy processing
    }
  }

  /**
   * Main entry point for processing patient messages
   * Uses LangGraph StateGraph for multi-agent orchestration (SAFETY-FIRST architecture)
   */
  async processMessage(input: ProcessMessageInput): Promise<AgentResponse> {
    const startTime = Date.now();

    try {
      // Update tool context for this request
      const toolContext: ToolContext = {
        conversationId: input.conversationId,
        messageId: input.messageId,
        userId: input.userId,
        guestSessionId: input.guestSessionId,
        role: input.role,
      };

      // If LangGraph is initialized, use it
      if (this.graphInitialized) {
        this.healthcareGraphService.updateToolContext(toolContext);

        const result: HealthcareGraphResult =
          await this.healthcareGraphService.processMessage(
            input.userMessage,
            input.conversationId,
            input.messageId,
            input.userId,
            input.guestSessionId,
            input.role,
          );

        // Handle emergency handoff
        if (
          result.requiresHandoff &&
          result.handoffReason?.startsWith('EMERGENCY')
        ) {
          await this.handoffService.createHandoff({
            conversationId: input.conversationId,
            userId: input.userId,
            reason: result.handoffReason,
            agentSummary: `Patient message triggered safety alert. Tools used: ${result.toolsUsed.join(', ')}. Risk score: ${result.riskScore}.`,
          });
        }

        // Store memory (if consented)
        await this.updateMemory(input, result.response);

        // Log completion
        await this.loggingService.logDecision({
          conversationId: input.conversationId,
          action: 'response_complete',
          reasoning: `LangGraph completed in ${Date.now() - startTime}ms using ${result.agentType || HealthcareAgentType.ROUTER}`,
          messageId: input.messageId,
          userId: input.userId,
        });

        return {
          message: result.response,
          agentType: result.agentType || HealthcareAgentType.ROUTER,
          requiresHandoff: result.requiresHandoff,
          handoffReason: result.handoffReason || undefined,
          safetyAlert: result.safetyTriggered
            ? {
                isSafetyConcern: true,
                trigger: undefined, // Safety trigger enum
                riskScore: result.riskScore,
                detectedKeywords: [],
                recommendedProvider: 'emergency' as any,
                requiresImmediateEscalation: result.requiresHandoff,
                safetyMessage: result.response,
              }
            : undefined,
          triageResult: result.triageResult as TriageResult | undefined,
          toolsUsed: result.toolsUsed,
          disclaimer:
            result.agentType === HealthcareAgentType.TRIAGE
              ? MEDICAL_DISCLAIMER
              : undefined,
        };
      }

      // Fallback to legacy processing if graph not initialized
      this.logger.warn(
        'LangGraph not initialized, falling back to legacy processing',
      );
      return this.processMessageLegacy(input);
    } catch (error) {
      this.logger.error('Error in healthcare orchestrator', error);

      await this.loggingService.logError({
        conversationId: input.conversationId,
        error: error instanceof Error ? error.message : 'Unknown error',
        userId: input.userId,
      });

      // Try legacy fallback on error
      try {
        return this.processMessageLegacy(input);
      } catch (fallbackError) {
        return {
          message:
            "I apologize, but I'm having trouble processing your request. For immediate medical concerns, please call 911 or contact your healthcare provider directly. For non-urgent matters, please try again or call our main line.",
          agentType: HealthcareAgentType.ROUTER,
          requiresHandoff: true,
          handoffReason: 'System error',
          toolsUsed: [],
        };
      }
    }
  }

  /**
   * Legacy processing (fallback if LangGraph unavailable)
   */
  private async processMessageLegacy(
    input: ProcessMessageInput,
  ): Promise<AgentResponse> {
    const startTime = Date.now();
    const toolsUsed: string[] = [];

    // ═══════════════════════════════════════════════════════════════
    // STEP 1: SAFETY CHECK (ALWAYS FIRST)
    // ═══════════════════════════════════════════════════════════════
    const safetyResult = await this.safetyService.checkMessageSafety(
      input.userMessage,
      input.conversationId,
      input.userId,
      input.guestSessionId,
    );

    if (safetyResult.isSafetyConcern) {
      await this.loggingService.logDecision({
        conversationId: input.conversationId,
        action: 'safety_alert_triggered',
        reasoning: `Safety alert: ${safetyResult.trigger}, Risk: ${safetyResult.riskScore}`,
        messageId: input.messageId,
        userId: input.userId,
      });

      // For critical emergencies, respond immediately
      if (safetyResult.requiresImmediateEscalation) {
        await this.handoffService.createHandoff({
          conversationId: input.conversationId,
          userId: input.userId,
          reason: `EMERGENCY: ${safetyResult.trigger}`,
          agentSummary: `Patient message triggered safety alert. Trigger: ${safetyResult.trigger}. Risk score: ${safetyResult.riskScore}. Detected keywords: ${safetyResult.detectedKeywords.join(', ')}`,
        });

        return {
          message: safetyResult.safetyMessage,
          agentType: HealthcareAgentType.SAFETY,
          requiresHandoff: true,
          handoffReason: `Emergency escalation: ${safetyResult.trigger}`,
          safetyAlert: safetyResult,
          toolsUsed: ['safety_check', 'emergency_escalation'],
        };
      }
    }

    // ═══════════════════════════════════════════════════════════════
    // STEP 2: ROUTE TO APPROPRIATE AGENT
    // ═══════════════════════════════════════════════════════════════
    const agentType = await this.routeToAgent(input.userMessage, input.role);
    toolsUsed.push('route_agent');

    await this.loggingService.logDecision({
      conversationId: input.conversationId,
      action: 'agent_routing',
      reasoning: `Routed to ${agentType}`,
      messageId: input.messageId,
      userId: input.userId,
    });

    // ═══════════════════════════════════════════════════════════════
    // STEP 3: BUILD CONTEXT
    // ═══════════════════════════════════════════════════════════════
    const context = await this.buildContext(input, agentType);

    // ═══════════════════════════════════════════════════════════════
    // STEP 4: GET AVAILABLE TOOLS FOR THIS AGENT
    // ═══════════════════════════════════════════════════════════════
    const availableTools = this.getToolsForAgent(agentType, input.role);

    // ═══════════════════════════════════════════════════════════════
    // STEP 5: AGENT PROCESSING LOOP
    // ═══════════════════════════════════════════════════════════════
    let finalResponse = '';
    let iterations = 0;
    let requiresHandoff = safetyResult.isSafetyConcern;
    let triageResult: TriageResult | undefined;

    const messages = [
      { role: 'system' as const, content: HEALTHCARE_SYSTEM_PROMPT },
      { role: 'system' as const, content: `Context:\n${context}` },
      { role: 'user' as const, content: input.userMessage },
    ];

    while (iterations < this.maxIterations) {
      iterations++;

      const response = await this.agentService.chatWithTools(
        messages,
        availableTools.map((t) => ({
          type: 'function' as const,
          function: {
            name: t.name,
            description: t.description,
            parameters: t.parameters,
          },
        })),
      );

      // Check for tool calls
      if (response.toolCalls && response.toolCalls.length > 0) {
        for (const toolCall of response.toolCalls) {
          const toolResult = await this.executeTool(
            toolCall.name,
            toolCall.arguments,
            input,
            agentType,
          );

          toolsUsed.push(toolCall.name);

          // Log tool call
          await this.loggingService.logToolCall({
            conversationId: input.conversationId,
            toolName: toolCall.name,
            input: toolCall.arguments,
            userId: input.userId,
          });

          // Track special results
          if (toolCall.name === 'assess_symptoms' && toolResult.triageResult) {
            triageResult = toolResult.triageResult;
          }

          if (toolResult.requiresHandoff) {
            requiresHandoff = true;
          }

          // Add tool result to conversation
          messages.push({
            role: 'assistant' as const,
            content: '',
            tool_calls: [
              {
                id: toolCall.id,
                type: 'function',
                function: {
                  name: toolCall.name,
                  arguments: JSON.stringify(toolCall.arguments),
                },
              },
            ],
          } as any);

          messages.push({
            role: 'tool' as const,
            content: JSON.stringify(toolResult.result),
            tool_call_id: toolCall.id,
          } as any);
        }
      } else {
        // No more tool calls, we have the final response
        finalResponse = response.content || '';
        break;
      }
    }

    // ═══════════════════════════════════════════════════════════════
    // STEP 6: ADD DISCLAIMER IF SYMPTOM-RELATED
    // ═══════════════════════════════════════════════════════════════
    const needsDisclaimer = this.shouldAddDisclaimer(
      input.userMessage,
      agentType,
      triageResult,
    );
    if (needsDisclaimer) {
      finalResponse += MEDICAL_DISCLAIMER;
    }

    // ═══════════════════════════════════════════════════════════════
    // STEP 7: STORE MEMORY (IF CONSENTED)
    // ═══════════════════════════════════════════════════════════════
    await this.updateMemory(input, finalResponse);

    // Log completion
    await this.loggingService.logDecision({
      conversationId: input.conversationId,
      action: 'response_complete',
      reasoning: `Legacy completed in ${Date.now() - startTime}ms, ${iterations} iterations using ${agentType}`,
      messageId: input.messageId,
      userId: input.userId,
    });

    return {
      message: finalResponse,
      agentType,
      requiresHandoff,
      handoffReason: requiresHandoff ? 'Escalation triggered' : undefined,
      safetyAlert: safetyResult.isSafetyConcern ? safetyResult : undefined,
      triageResult,
      toolsUsed,
      disclaimer: needsDisclaimer ? MEDICAL_DISCLAIMER : undefined,
    };
  }

  /**
   * Route to appropriate specialized agent
   */
  private async routeToAgent(
    message: string,
    role: Role,
  ): Promise<HealthcareAgentType> {
    const lowerMessage = message.toLowerCase();

    // Safety-related keywords (already handled but might need follow-up)
    const safetyKeywords = [
      'emergency',
      'urgent',
      'immediately',
      'help me',
      '911',
    ];
    if (safetyKeywords.some((k) => lowerMessage.includes(k))) {
      return HealthcareAgentType.SAFETY;
    }

    // Symptom-related keywords
    const symptomKeywords = [
      'symptom',
      'pain',
      'hurts',
      'feeling',
      'sick',
      'fever',
      'ache',
      'sore',
      'swollen',
    ];
    if (symptomKeywords.some((k) => lowerMessage.includes(k))) {
      return HealthcareAgentType.TRIAGE;
    }

    // Appointment-related keywords
    const appointmentKeywords = [
      'appointment',
      'schedule',
      'book',
      'reschedule',
      'cancel',
      'visit',
      'see doctor',
    ];
    if (appointmentKeywords.some((k) => lowerMessage.includes(k))) {
      return HealthcareAgentType.APPOINTMENT;
    }

    // Insurance/policy keywords
    const policyKeywords = [
      'insurance',
      'coverage',
      'policy',
      'billing',
      'cost',
      'payment',
      'copay',
      'deductible',
      'hours',
      'location',
    ];
    if (policyKeywords.some((k) => lowerMessage.includes(k))) {
      return HealthcareAgentType.POLICY_INSURANCE;
    }

    // Follow-up keywords
    const followUpKeywords = [
      'follow-up',
      'follow up',
      'followup',
      'check back',
      'reminder',
      'after visit',
    ];
    if (followUpKeywords.some((k) => lowerMessage.includes(k))) {
      return HealthcareAgentType.FOLLOW_UP;
    }

    // Default to policy/insurance for general questions
    return HealthcareAgentType.POLICY_INSURANCE;
  }

  /**
   * Build context for the agent
   */
  private async buildContext(
    input: ProcessMessageInput,
    agentType: HealthcareAgentType,
  ): Promise<string> {
    const contextParts: string[] = [];

    // Add role context
    contextParts.push(`Patient Role: ${input.role}`);
    contextParts.push(`Agent Type: ${agentType}`);

    // Add RAG context based on agent type
    if (
      agentType === HealthcareAgentType.POLICY_INSURANCE ||
      agentType === HealthcareAgentType.TRIAGE
    ) {
      const ragResults = await this.ragService.search(input.userMessage, 3);
      if (ragResults.length > 0) {
        contextParts.push('\n--- Relevant Information ---');
        for (const doc of ragResults) {
          contextParts.push(
            `[${doc.title}]: ${doc.content.substring(0, 500)}...`,
          );
        }
      }
    }

    // Add patient memory (if consented)
    if (input.userId) {
      const hasConsentForPrefs = await this.consentService.hasConsent(
        ConsentType.PREFERENCES,
        input.userId,
      );
      if (hasConsentForPrefs) {
        const preferences = await this.memoryService.getLongTermMemory(
          input.userId,
        );
        const prefEntries = Object.entries(preferences);
        if (prefEntries.length > 0) {
          contextParts.push('\n--- Patient Preferences ---');
          for (const [key, pref] of prefEntries.slice(0, 5)) {
            contextParts.push(`${key}: ${pref.value}`);
          }
        }
      }
    }

    return contextParts.join('\n');
  }

  /**
   * Get tools available for specific agent and role
   */
  private getToolsForAgent(agentType: HealthcareAgentType, role: Role) {
    return HEALTHCARE_TOOLS.filter((tool) => {
      // Tool must be for this agent OR router (general tools)
      const isForAgent =
        tool.agentType === agentType ||
        tool.agentType === HealthcareAgentType.ROUTER;
      // User must have permission
      const hasPermission = tool.roles.includes(role);
      return isForAgent && hasPermission;
    });
  }

  /**
   * Execute a tool
   */
  private async executeTool(
    toolName: string,
    args: any,
    input: ProcessMessageInput,
    agentType: HealthcareAgentType,
  ): Promise<{
    result: any;
    requiresHandoff?: boolean;
    triageResult?: TriageResult;
  }> {
    try {
      switch (toolName) {
        // Safety Tools
        case 'trigger_emergency_escalation':
          await this.handoffService.createHandoff({
            conversationId: input.conversationId,
            userId: input.userId,
            reason: args.reason,
            agentSummary: `Emergency escalation triggered. Symptoms: ${args.detectedSymptoms?.join(', ') || 'N/A'}`,
          });
          return {
            result: { success: true, message: 'Emergency services notified' },
            requiresHandoff: true,
          };

        case 'escalate_to_nurse':
        case 'escalate_to_doctor':
          await this.handoffService.createHandoff({
            conversationId: input.conversationId,
            userId: input.userId,
            reason: args.reason,
            agentSummary: `${toolName === 'escalate_to_nurse' ? 'Nurse' : 'Doctor'} escalation requested. Reason: ${args.reason}`,
          });
          return {
            result: {
              success: true,
              message: `${toolName === 'escalate_to_nurse' ? 'Nurse' : 'Doctor'} has been notified`,
            },
            requiresHandoff: true,
          };

        // Triage Tools
        case 'assess_symptoms':
          const triageResult = await this.triageService.assessSymptoms(
            args.symptoms,
            input.userId,
            input.guestSessionId,
            input.conversationId,
            args.severity,
          );
          return {
            result: {
              triageLevel: triageResult.triageLevel,
              suggestedDepartment: triageResult.suggestedDepartment,
              urgencyMessage: triageResult.urgencyMessage,
              disclaimer: triageResult.disclaimer,
              canScheduleAppointment: triageResult.canScheduleAppointment,
            },
            triageResult,
            requiresHandoff: triageResult.triageLevel === TriageLevel.EMERGENCY,
          };

        case 'recommend_department':
          const deptResult = await this.triageService.assessSymptoms(
            args.primaryConcern,
            input.userId,
            input.guestSessionId,
          );
          return {
            result: {
              suggestedDepartment: deptResult.suggestedDepartment,
              reasoning: deptResult.reasoning,
              disclaimer: 'This is a routing suggestion, not medical advice.',
            },
          };

        // Appointment Tools
        case 'check_appointment_availability':
          return {
            result: {
              available: true,
              slots: ['9:00 AM', '10:30 AM', '2:00 PM', '3:30 PM'],
              department: args.department,
              note: 'Please call to confirm availability for specific providers.',
            },
          };

        case 'book_appointment':
          if (!input.userId && input.role !== Role.GUEST) {
            return {
              result: {
                success: false,
                error: 'Authentication required for booking',
              },
            };
          }
          const appointmentResult =
            await this.appointmentsService.createAppointment({
              userId: input.userId,
              guestName: args.patientName,
              guestEmail: '',
              guestPhone: args.contactNumber,
              date: args.date,
              time: args.time,
              purpose: args.reason,
              department: args.department as Department,
            });
          if (!appointmentResult.success) {
            return { result: appointmentResult };
          }
          return {
            result: {
              success: true,
              appointmentId: appointmentResult.data?.id,
              message: appointmentResult.message,
            },
          };

        case 'get_patient_appointments':
          if (!input.userId) {
            return {
              result: {
                appointments: [],
                message: 'Please log in to view appointments',
              },
            };
          }
          const appointments =
            await this.appointmentsService.getUserAppointments(input.userId);
          return {
            result: {
              appointments: appointments.map((a) => ({
                id: a.id,
                date: a.date,
                time: a.time,
                department: a.department,
                status: a.status,
              })),
            },
          };

        case 'cancel_appointment':
          const cancelResult = await this.appointmentsService.cancelAppointment(
            args.appointmentId,
            args.reason,
          );
          return { result: cancelResult };

        // Policy/Insurance Tools
        case 'search_policies':
        case 'search_insurance_info':
          const docs = await this.ragService.search(args.query, 3);
          return {
            result: {
              found: docs.length > 0,
              information: docs.map((d) => ({
                title: d.title,
                content: d.content.substring(0, 500),
              })),
            },
          };

        case 'get_facility_hours':
          return {
            result: {
              generalHours:
                'Monday-Friday: 8:00 AM - 6:00 PM, Saturday: 9:00 AM - 1:00 PM',
              urgentCare: '24/7',
              emergency: '24/7',
              note: 'Individual department hours may vary.',
            },
          };

        case 'get_contact_info':
          return {
            result: {
              mainLine: '1-800-HEALTH-1',
              appointments: '1-800-HEALTH-2',
              emergency: '911',
              nurseLine: '1-800-HEALTH-3',
            },
          };

        // Follow-up Tools
        case 'create_follow_up':
          if (!input.userId) {
            return {
              result: {
                success: false,
                error: 'Account required for follow-ups',
              },
            };
          }
          const followUp = await this.followUpService.createFollowUp({
            userId: input.userId,
            purpose: args.purpose,
            scheduledDate: args.scheduledDate
              ? new Date(args.scheduledDate)
              : undefined,
            preferredContactMethod: args.contactMethod,
          });
          return {
            result: {
              success: true,
              referenceNumber: followUp.referenceNumber,
              message: 'Follow-up created successfully',
            },
          };

        case 'get_follow_ups':
          if (!input.userId) {
            return { result: { followUps: [] } };
          }
          const followUps = await this.followUpService.getPatientFollowUps(
            input.userId,
          );
          return {
            result: {
              followUps: followUps.map((f) => ({
                referenceNumber: f.referenceNumber,
                purpose: f.purpose,
                status: f.status,
                scheduledDate: f.scheduledDate,
              })),
            },
          };

        // Consent Tools
        case 'request_consent':
          const consentText = this.consentService.getConsentText(
            args.consentType as ConsentType,
          );
          return {
            result: {
              consentType: args.consentType,
              consentText,
              action: 'Please confirm you agree to the above consent.',
            },
          };

        case 'check_consent':
          const hasConsent = await this.consentService.hasConsent(
            args.consentType as ConsentType,
            input.userId,
            input.guestSessionId,
          );
          return { result: { hasConsent, consentType: args.consentType } };

        // Memory Tools
        case 'remember_patient_preference':
          if (!input.userId) {
            return { result: { success: false, error: 'Account required' } };
          }
          const hasConsentForPref = await this.consentService.hasConsent(
            ConsentType.PREFERENCES,
            input.userId,
          );
          if (!hasConsentForPref) {
            return {
              result: {
                success: false,
                error: 'Consent required for storing preferences',
              },
            };
          }
          await this.memoryService.saveLongTermMemory(
            input.userId,
            args.preferenceKey,
            args.preferenceValue,
            'preference',
          );
          return { result: { success: true } };

        case 'recall_patient_preferences':
          if (!input.userId) {
            return { result: { preferences: {} } };
          }
          const prefs = await this.memoryService.getLongTermMemory(
            input.userId,
          );
          return {
            result: {
              preferences: prefs,
            },
          };

        default:
          return { result: { error: 'Unknown tool' } };
      }
    } catch (error) {
      this.logger.error(`Tool execution error: ${toolName}`, error);
      return { result: { error: 'Tool execution failed' } };
    }
  }

  /**
   * Determine if medical disclaimer should be added
   */
  private shouldAddDisclaimer(
    message: string,
    agentType: HealthcareAgentType,
    triageResult?: TriageResult,
  ): boolean {
    // Always add for triage
    if (agentType === HealthcareAgentType.TRIAGE) return true;
    if (triageResult) return true;

    // Check for symptom-related keywords
    const symptomKeywords = [
      'symptom',
      'pain',
      'hurt',
      'fever',
      'sick',
      'medicine',
      'medication',
      'treatment',
      'diagnosis',
      'doctor',
      'disease',
      'condition',
      'health',
    ];
    return symptomKeywords.some((k) => message.toLowerCase().includes(k));
  }

  /**
   * Update memory (with consent check)
   */
  private async updateMemory(
    input: ProcessMessageInput,
    response: string,
  ): Promise<void> {
    if (!input.userId) return;

    try {
      const hasConsent = await this.consentService.hasConsent(
        ConsentType.DATA_STORAGE,
        input.userId,
      );

      if (hasConsent) {
        // Store short-term context
        await this.memoryService.saveShortTermMemory(
          input.userId,
          `last_interaction_${input.conversationId}`,
          input.userMessage.substring(0, 200),
        );
      }
    } catch (error) {
      this.logger.warn('Failed to update memory', error);
    }
  }
}
