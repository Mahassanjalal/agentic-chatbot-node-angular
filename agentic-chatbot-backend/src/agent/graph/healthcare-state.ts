import { BaseMessage } from '@langchain/core/messages';
import { Annotation } from '@langchain/langgraph';
import { HealthcareAgentType, TriageLevel, Role } from '../../common/enums';
import { SafetyCheckResult } from '../../safety/safety.service';
import { TriageResult } from '../../triage/triage.service';

/**
 * Healthcare Agent State Definition for LangGraph
 *
 * This defines the state that flows through the StateGraph.
 * Each node can read and update this state.
 */

/**
 * State annotation with reducers for proper message accumulation
 */
export const HealthcareStateAnnotation = Annotation.Root({
  // Messages in the conversation (automatically accumulated)
  messages: Annotation<BaseMessage[]>({
    reducer: (current, update) => [...current, ...update],
    default: () => [],
  }),

  // Current agent handling the request
  currentAgent: Annotation<HealthcareAgentType | null>({
    reducer: (_, update) => update,
    default: () => null,
  }),

  // Safety check result
  safetyResult: Annotation<SafetyCheckResult | null>({
    reducer: (_, update) => update,
    default: () => null,
  }),

  // Whether safety was triggered
  safetyTriggered: Annotation<boolean>({
    reducer: (_, update) => update,
    default: () => false,
  }),

  // Risk score from safety check (0-100)
  riskScore: Annotation<number>({
    reducer: (_, update) => update,
    default: () => 0,
  }),

  // Triage result if symptoms were assessed
  triageResult: Annotation<{
    triageLevel: string;
    suggestedDepartment: string;
    canScheduleAppointment: boolean;
  } | null>({
    reducer: (_, update) => update,
    default: () => null,
  }),

  // Whether handoff to human is required
  requiresHandoff: Annotation<boolean>({
    reducer: (_, update) => update,
    default: () => false,
  }),

  // Reason for handoff
  handoffReason: Annotation<string | null>({
    reducer: (_, update) => update,
    default: () => null,
  }),

  // User/session information
  userId: Annotation<string | undefined>({
    reducer: (_, update) => update,
    default: () => undefined,
  }),

  guestSessionId: Annotation<string | undefined>({
    reducer: (_, update) => update,
    default: () => undefined,
  }),

  conversationId: Annotation<string>({
    reducer: (_, update) => update,
    default: () => '',
  }),

  messageId: Annotation<string>({
    reducer: (_, update) => update,
    default: () => '',
  }),

  // User role for permission checks
  role: Annotation<Role>({
    reducer: (_, update) => update,
    default: () => Role.GUEST,
  }),

  // Original user message for routing
  userMessage: Annotation<string>({
    reducer: (_, update) => update,
    default: () => '',
  }),

  // Context from RAG/memory
  contextInfo: Annotation<string>({
    reducer: (_, update) => update,
    default: () => '',
  }),

  // Tools that were used during processing
  toolsUsed: Annotation<string[]>({
    reducer: (current, update) => [...current, ...update],
    default: () => [],
  }),

  // Final response to return
  finalResponse: Annotation<string>({
    reducer: (_, update) => update,
    default: () => '',
  }),

  // Whether to add medical disclaimer
  addDisclaimer: Annotation<boolean>({
    reducer: (_, update) => update,
    default: () => false,
  }),

  // Iteration count for loop prevention
  iteration: Annotation<number>({
    reducer: (_, update) => update,
    default: () => 0,
  }),

  // Whether processing is complete
  isComplete: Annotation<boolean>({
    reducer: (_, update) => update,
    default: () => false,
  }),
});

/**
 * Type for the state
 */
export type HealthcareState = typeof HealthcareStateAnnotation.State;

/**
 * Initial state factory
 */
export function createInitialState(input: {
  userMessage: string;
  conversationId: string;
  messageId: string;
  userId: string | null;
  guestSessionId: string | null;
  role: string;
}): Partial<HealthcareState> {
  return {
    messages: [],
    currentAgent: null,
    safetyResult: null,
    safetyTriggered: false,
    riskScore: 0,
    triageResult: null,
    requiresHandoff: false,
    handoffReason: null,
    userId: input.userId || undefined,
    guestSessionId: input.guestSessionId || undefined,
    conversationId: input.conversationId,
    messageId: input.messageId,
    role: input.role as Role,
    userMessage: input.userMessage,
    contextInfo: '',
    toolsUsed: [],
    finalResponse: '',
    addDisclaimer: false,
    iteration: 0,
    isComplete: false,
  };
}

/**
 * Healthcare graph configuration constants
 */
export const GRAPH_CONFIG = {
  MAX_ITERATIONS: 10,
  EMERGENCY_RISK_THRESHOLD: 80,
  HIGH_RISK_THRESHOLD: 60,
} as const;
