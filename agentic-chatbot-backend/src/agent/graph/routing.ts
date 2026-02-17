import { HealthcareState, GRAPH_CONFIG } from './healthcare-state';
import { HealthcareAgentType } from '../../common/enums';

/**
 * Routing function: Determines if message requires emergency handling
 */
export function routeAfterSafety(state: HealthcareState): string {
  // If safety service flagged this as immediate escalation
  if (state.requiresHandoff || state.safetyTriggered) {
    if (state.riskScore >= GRAPH_CONFIG.EMERGENCY_RISK_THRESHOLD) {
      return 'emergency';
    }
    // High risk but not emergency - add monitoring
    if (state.riskScore >= GRAPH_CONFIG.HIGH_RISK_THRESHOLD) {
      return 'router'; // Continue but with heightened awareness
    }
  }
  return 'router';
}

/**
 * Routing function: Routes to appropriate specialized agent
 */
export function routeToAgent(state: HealthcareState): string {
  switch (state.currentAgent) {
    case HealthcareAgentType.SAFETY:
      return 'emergency';
    case HealthcareAgentType.TRIAGE:
      return 'triage';
    case HealthcareAgentType.APPOINTMENT:
      return 'appointment';
    case HealthcareAgentType.POLICY_INSURANCE:
      return 'policy';
    case HealthcareAgentType.FOLLOW_UP:
      return 'followup';
    default:
      return 'policy'; // Default to policy/general info
  }
}

/**
 * Routing function: After agent processing, determine next step
 */
export function routeAfterAgent(state: HealthcareState): string {
  // Check if we're done
  if (state.isComplete) {
    return 'end';
  }

  // Check for handoff requirement (emergency during conversation)
  if (state.requiresHandoff) {
    return 'emergency';
  }

  // Check iteration limit
  if (state.iteration >= GRAPH_CONFIG.MAX_ITERATIONS) {
    return 'response'; // Force response generation
  }

  // Check if we need to build final response
  if (state.finalResponse && state.finalResponse.length > 0) {
    return 'response';
  }

  // Continue processing (shouldn't normally reach here)
  return 'response';
}

/**
 * Edge map for safety routing
 */
export const SAFETY_ROUTE_MAP = {
  emergency: 'emergency',
  router: 'router',
} as const;

/**
 * Edge map for agent routing
 */
export const AGENT_ROUTE_MAP = {
  emergency: 'emergency',
  triage: 'triage',
  appointment: 'appointment',
  policy: 'policy',
  followup: 'followup',
} as const;

/**
 * Edge map for post-agent routing
 */
export const POST_AGENT_ROUTE_MAP = {
  end: '__end__',
  emergency: 'emergency',
  response: 'response',
} as const;

/**
 * Graph node names constants
 */
export const NODE_NAMES = {
  SAFETY: 'safety',
  ROUTER: 'router',
  CONTEXT: 'context',
  EMERGENCY: 'emergency',
  TRIAGE: 'triage',
  APPOINTMENT: 'appointment',
  POLICY: 'policy',
  FOLLOWUP: 'followup',
  RESPONSE: 'response',
} as const;

export type NodeName = (typeof NODE_NAMES)[keyof typeof NODE_NAMES];
