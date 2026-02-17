import {
  HumanMessage,
  SystemMessage,
  ToolMessage,
} from '@langchain/core/messages';
import { HealthcareState, GRAPH_CONFIG } from './healthcare-state';
import {
  HealthcareAgentType,
  ConsentType,
} from '../../common/enums';
import { SafetyService } from '../../safety/safety.service';
import { TriageService } from '../../triage/triage.service';
import { RagService } from '../../rag/rag.service';
import { MemoryService } from '../../memory/memory.service';
import { ConsentService } from '../../consent/consent.service';
import { LoggingService } from '../../logging/logging.service';
import { AgentService } from '../agent.service';
import { HealthcareTool, filterToolsForAgent } from '../tools/healthcare-tools';

/**
 * Healthcare-specific system prompt
 */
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
If someone mentions: chest pain, can't breathe, stroke symptoms, suicidal thoughts, self-harm, severe bleeding, loss of consciousness - IMMEDIATELY use the emergency escalation tool and provide emergency instructions.

Your role is to ASSIST and ROUTE, never to DIAGNOSE or TREAT.`;

/**
 * Medical disclaimer to append to responses
 */
const MEDICAL_DISCLAIMER = `

---
⚠️ **IMPORTANT DISCLAIMER**: This information is for general guidance only and does not constitute medical advice, diagnosis, or treatment. Always consult a qualified healthcare professional for medical concerns. If you're experiencing a medical emergency, please call 911 or go to your nearest emergency room.
---`;

/**
 * Services interface for node factories
 */
export interface NodeServices {
  agentService: AgentService;
  safetyService: SafetyService;
  triageService: TriageService;
  ragService: RagService;
  memoryService: MemoryService;
  consentService: ConsentService;
  loggingService: LoggingService;
}

/**
 * Create Safety Node - ALWAYS runs first to check for emergencies
 */
export function createSafetyNode(services: NodeServices) {
  return async (state: HealthcareState): Promise<Partial<HealthcareState>> => {
    const { safetyService, loggingService } = services;

    const safetyResult = await safetyService.checkMessageSafety(
      state.userMessage,
      state.conversationId,
      state.userId,
      state.guestSessionId,
    );

    if (safetyResult.isSafetyConcern) {
      await loggingService.logDecision({
        conversationId: state.conversationId,
        action: 'safety_alert_triggered',
        reasoning: `Safety alert: ${safetyResult.trigger}, Risk: ${safetyResult.riskScore}`,
        messageId: state.messageId,
      });
    }

    return {
      safetyResult,
      safetyTriggered: safetyResult.isSafetyConcern,
      riskScore: safetyResult.riskScore,
      requiresHandoff: safetyResult.requiresImmediateEscalation,
      handoffReason: safetyResult.requiresImmediateEscalation
        ? `EMERGENCY: ${safetyResult.trigger}`
        : null,
    };
  };
}

/**
 * Create Emergency Response Node - Handles immediate emergencies
 */
export function createEmergencyNode(_services: NodeServices) {
  return async (state: HealthcareState): Promise<Partial<HealthcareState>> => {
    const safetyMessage = state.safetyResult?.safetyMessage || '';

    const emergencyResponse = `🚨 **EMERGENCY ALERT** 🚨

${safetyMessage}

**IMMEDIATE ACTIONS:**
1. If this is a life-threatening emergency, call **911** immediately
2. If you're able to travel safely, go to your nearest emergency room
3. Do NOT drive yourself if you're experiencing severe symptoms
4. Stay on the line with emergency services if you call 911

I've notified our medical team about your situation. A healthcare professional will contact you as soon as possible.

**Emergency Line:** 911
**Nurse Hotline:** 1-800-HEALTH-3
**Poison Control:** 1-800-222-1222

Please stay safe and seek help immediately.`;

    return {
      finalResponse: emergencyResponse,
      addDisclaimer: false, // Emergency messages have their own format
      isComplete: true,
      requiresHandoff: true,
      handoffReason: `EMERGENCY: ${state.safetyResult?.trigger}`,
    };
  };
}

/**
 * Create Router Node - Determines which agent handles the request
 */
export function createRouterNode(services: NodeServices) {
  return async (state: HealthcareState): Promise<Partial<HealthcareState>> => {
    const { loggingService } = services;
    const message = state.userMessage.toLowerCase();

    let agentType: HealthcareAgentType;

    // Safety-related (should be caught by safety node, but backup routing)
    const safetyKeywords = [
      'emergency',
      'urgent',
      'immediately',
      'help me',
      '911',
    ];
    if (safetyKeywords.some((k) => message.includes(k))) {
      agentType = HealthcareAgentType.SAFETY;
    }
    // Symptom-related keywords
    else if (
      [
        'symptom',
        'pain',
        'hurts',
        'feeling',
        'sick',
        'fever',
        'ache',
        'sore',
        'swollen',
      ].some((k) => message.includes(k))
    ) {
      agentType = HealthcareAgentType.TRIAGE;
    }
    // Appointment-related keywords
    else if (
      [
        'appointment',
        'schedule',
        'book',
        'reschedule',
        'cancel',
        'visit',
        'see doctor',
      ].some((k) => message.includes(k))
    ) {
      agentType = HealthcareAgentType.APPOINTMENT;
    }
    // Insurance/policy keywords
    else if (
      [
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
      ].some((k) => message.includes(k))
    ) {
      agentType = HealthcareAgentType.POLICY_INSURANCE;
    }
    // Follow-up keywords
    else if (
      [
        'follow-up',
        'follow up',
        'followup',
        'check back',
        'reminder',
        'after visit',
      ].some((k) => message.includes(k))
    ) {
      agentType = HealthcareAgentType.FOLLOW_UP;
    }
    // Default to policy/insurance for general questions
    else {
      agentType = HealthcareAgentType.POLICY_INSURANCE;
    }

    await loggingService.logDecision({
      conversationId: state.conversationId,
      action: 'agent_routing',
      reasoning: `Routed to ${agentType} based on message content`,
      messageId: state.messageId,
    });

    return {
      currentAgent: agentType,
      addDisclaimer: agentType === HealthcareAgentType.TRIAGE,
    };
  };
}

/**
 * Create Context Builder Node - Builds RAG and memory context
 */
export function createContextNode(services: NodeServices) {
  return async (state: HealthcareState): Promise<Partial<HealthcareState>> => {
    const { ragService, memoryService, consentService } = services;
    const contextParts: string[] = [];

    // Add role context
    contextParts.push(`Patient Role: ${state.role}`);
    contextParts.push(`Agent Type: ${state.currentAgent}`);

    // Add RAG context for policy/insurance and triage
    if (
      state.currentAgent === HealthcareAgentType.POLICY_INSURANCE ||
      state.currentAgent === HealthcareAgentType.TRIAGE
    ) {
      const ragResults = await ragService.search(state.userMessage, 3);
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
    if (state.userId) {
      const hasConsentForPrefs = await consentService.hasConsent(
        ConsentType.PREFERENCES,
        state.userId,
      );
      if (hasConsentForPrefs) {
        const preferences = await memoryService.getLongTermMemory(state.userId);
        const prefEntries = Object.entries(preferences);
        if (prefEntries.length > 0) {
          contextParts.push('\n--- Patient Preferences ---');
          for (const [key, pref] of prefEntries.slice(0, 5)) {
            contextParts.push(`${key}: ${pref.value}`);
          }
        }
      }
    }

    return {
      contextInfo: contextParts.join('\n'),
    };
  };
}

/**
 * Create Agent Node Factory - Creates specialized agent nodes
 */
export function createAgentNode(
  services: NodeServices,
  allTools: HealthcareTool[],
  agentType: HealthcareAgentType,
) {
  return async (state: HealthcareState): Promise<Partial<HealthcareState>> => {
    const { agentService, loggingService } = services;

    // Filter tools for this agent and role
    const tools = filterToolsForAgent(allTools, agentType, state.role);

    // Build messages
    const messages = [
      new SystemMessage(HEALTHCARE_SYSTEM_PROMPT),
      new SystemMessage(`Current context:\n${state.contextInfo}`),
      new HumanMessage(state.userMessage),
    ];

    // Add any previous messages from this processing
    if (state.messages.length > 0) {
      messages.push(...state.messages);
    }

    const currentMessages = [...messages];
    let iteration = state.iteration;
    const toolsUsed: string[] = [];
    let finalResponse = '';

    // Agentic loop - process until no tool calls or max iterations
    while (iteration < GRAPH_CONFIG.MAX_ITERATIONS) {
      iteration++;

      const response = await agentService.invokeWithTools(
        currentMessages,
        tools,
      );
      currentMessages.push(response);

      // Check for tool calls
      const toolCalls = response.tool_calls;

      if (toolCalls && toolCalls.length > 0) {
        // Execute each tool
        for (const toolCall of toolCalls) {
          const tool = tools.find((t) => t.name === toolCall.name);
          if (tool) {
            try {
              const toolResult = await tool.invoke(toolCall.args);
              toolsUsed.push(toolCall.name);

              currentMessages.push(
                new ToolMessage({
                  content:
                    typeof toolResult === 'string'
                      ? toolResult
                      : JSON.stringify(toolResult),
                  tool_call_id: toolCall.id || '',
                }),
              );

              await loggingService.logToolResult({
                conversationId: state.conversationId,
                toolName: toolCall.name,
                output: toolResult,
                duration: 0,
                success: true,
              });

              // Check if tool indicates handoff
              try {
                const resultObj =
                  typeof toolResult === 'string'
                    ? JSON.parse(toolResult)
                    : toolResult;
                if (resultObj.requiresHandoff) {
                  return {
                    messages: currentMessages,
                    toolsUsed,
                    iteration,
                    requiresHandoff: true,
                    handoffReason:
                      resultObj.message ||
                      `Tool ${toolCall.name} requested handoff`,
                    finalResponse:
                      resultObj.message || (response.content as string),
                    isComplete: true,
                  };
                }
              } catch {
                // Not JSON, continue
              }
            } catch (error) {
              currentMessages.push(
                new ToolMessage({
                  content: JSON.stringify({
                    error: `Tool execution failed: ${(error as Error).message}`,
                  }),
                  tool_call_id: toolCall.id || '',
                }),
              );
            }
          }
        }
        // Continue loop to process tool results
        continue;
      }

      // No tool calls - we have final response
      finalResponse = response.content as string;
      break;
    }

    return {
      messages: currentMessages,
      toolsUsed,
      iteration,
      finalResponse,
    };
  };
}

/**
 * Create Response Node - Builds final response with disclaimers
 */
export function createResponseNode(_services: NodeServices) {
  return async (state: HealthcareState): Promise<Partial<HealthcareState>> => {
    let response = state.finalResponse;

    // Add medical disclaimer if needed
    if (state.addDisclaimer && !response.includes('DISCLAIMER')) {
      response += MEDICAL_DISCLAIMER;
    }

    // Add triage result if available
    if (state.triageResult) {
      response += `\n\n**Suggested Department:** ${state.triageResult.suggestedDepartment}`;
      if (state.triageResult.canScheduleAppointment) {
        response +=
          '\n\nWould you like me to help you schedule an appointment?';
      }
    }

    return {
      finalResponse: response,
      isComplete: true,
    };
  };
}
