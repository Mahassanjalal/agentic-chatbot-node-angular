import { Injectable } from '@nestjs/common';
import {
  StateGraph,
  END,
  START,
  CompiledStateGraph,
} from '@langchain/langgraph';
import {
  HealthcareStateAnnotation,
  HealthcareState,
  createInitialState,
} from './healthcare-state';
import {
  createSafetyNode,
  createEmergencyNode,
  createRouterNode,
  createContextNode,
  createAgentNode,
  createResponseNode,
  NodeServices,
} from './agent-nodes';
import {
  routeAfterSafety,
  routeToAgent,
  routeAfterAgent,
  NODE_NAMES,
  SAFETY_ROUTE_MAP,
  AGENT_ROUTE_MAP,
  POST_AGENT_ROUTE_MAP,
} from './routing';
import { AgentService } from '../agent.service';
import { SafetyService } from '../../safety/safety.service';
import { TriageService } from '../../triage/triage.service';
import { RagService } from '../../rag/rag.service';
import { MemoryService } from '../../memory/memory.service';
import { ConsentService } from '../../consent/consent.service';
import { LoggingService } from '../../logging/logging.service';
import { HandoffService } from '../../handoff/handoff.service';
import { AppointmentsService } from '../../appointments/appointments.service';
import { FollowUpService } from '../../follow-up/follow-up.service';
import { KnowledgeBaseService } from '../../knowledge-base/knowledge-base.service';
import {
  createAllHealthcareTools,
  HealthcareTool,
  ToolContext,
} from '../tools/healthcare-tools';
import { HealthcareAgentType, Role } from '../../common/enums';

/**
 * Healthcare Graph Service
 * Manages the LangGraph StateGraph for healthcare conversations
 */
@Injectable()
export class HealthcareGraphService {
  private graph: CompiledStateGraph<
    HealthcareState,
    Partial<HealthcareState>,
    string
  > | null = null;
  private tools: HealthcareTool[] = [];

  private toolContext: ToolContext | null = null;

  constructor(
    private readonly agentService: AgentService,
    private readonly safetyService: SafetyService,
    private readonly triageService: TriageService,
    private readonly ragService: RagService,
    private readonly memoryService: MemoryService,
    private readonly consentService: ConsentService,
    private readonly loggingService: LoggingService,
    private readonly handoffService: HandoffService,
    private readonly appointmentsService: AppointmentsService,
    private readonly followUpService: FollowUpService,
    private readonly knowledgeBaseService: KnowledgeBaseService,
  ) {}

  /**
   * Initialize the healthcare graph with all nodes and edges
   */
  initialize(toolContext: ToolContext): void {
    this.toolContext = toolContext;

    const nodeServices: NodeServices = {
      agentService: this.agentService,
      safetyService: this.safetyService,
      triageService: this.triageService,
      ragService: this.ragService,
      memoryService: this.memoryService,
      consentService: this.consentService,
      loggingService: this.loggingService,
    };

    // Create tools with context getter function
    const toolServices = {
      handoffService: this.handoffService,
      triageService: this.triageService,
      appointmentsService: this.appointmentsService,
      ragService: this.ragService,
      knowledgeBaseService: this.knowledgeBaseService,
      followUpService: this.followUpService,
      consentService: this.consentService,
      memoryService: this.memoryService,
    };
    this.tools = createAllHealthcareTools(
      toolServices,
      () => this.toolContext!,
    );

    // Build the graph
    const workflow = new StateGraph(HealthcareStateAnnotation)
      // Add nodes
      .addNode(NODE_NAMES.SAFETY, createSafetyNode(nodeServices))
      .addNode(NODE_NAMES.ROUTER, createRouterNode(nodeServices))
      .addNode(NODE_NAMES.CONTEXT, createContextNode(nodeServices))
      .addNode(NODE_NAMES.EMERGENCY, createEmergencyNode(nodeServices))
      .addNode(
        NODE_NAMES.TRIAGE,
        createAgentNode(nodeServices, this.tools, HealthcareAgentType.TRIAGE),
      )
      .addNode(
        NODE_NAMES.APPOINTMENT,
        createAgentNode(
          nodeServices,
          this.tools,
          HealthcareAgentType.APPOINTMENT,
        ),
      )
      .addNode(
        NODE_NAMES.POLICY,
        createAgentNode(
          nodeServices,
          this.tools,
          HealthcareAgentType.POLICY_INSURANCE,
        ),
      )
      .addNode(
        NODE_NAMES.FOLLOWUP,
        createAgentNode(
          nodeServices,
          this.tools,
          HealthcareAgentType.FOLLOW_UP,
        ),
      )
      .addNode(NODE_NAMES.RESPONSE, createResponseNode(nodeServices))

      // Entry point - always start with safety check
      .addEdge(START, NODE_NAMES.SAFETY)

      // Safety routes to emergency or router based on risk
      .addConditionalEdges(
        NODE_NAMES.SAFETY,
        routeAfterSafety,
        SAFETY_ROUTE_MAP,
      )

      // Router determines which specialized agent handles
      .addEdge(NODE_NAMES.ROUTER, NODE_NAMES.CONTEXT)
      .addConditionalEdges(NODE_NAMES.CONTEXT, routeToAgent, AGENT_ROUTE_MAP)

      // Agent nodes route to response or emergency
      .addConditionalEdges(
        NODE_NAMES.TRIAGE,
        routeAfterAgent,
        POST_AGENT_ROUTE_MAP,
      )
      .addConditionalEdges(
        NODE_NAMES.APPOINTMENT,
        routeAfterAgent,
        POST_AGENT_ROUTE_MAP,
      )
      .addConditionalEdges(
        NODE_NAMES.POLICY,
        routeAfterAgent,
        POST_AGENT_ROUTE_MAP,
      )
      .addConditionalEdges(
        NODE_NAMES.FOLLOWUP,
        routeAfterAgent,
        POST_AGENT_ROUTE_MAP,
      )

      // Emergency always goes to END after response
      .addEdge(NODE_NAMES.EMERGENCY, END)

      // Response node ends the flow
      .addEdge(NODE_NAMES.RESPONSE, END);

    // Compile the graph
    this.graph = workflow.compile();
  }

  /**
   * Process a message through the healthcare graph
   */
  async processMessage(
    message: string,
    conversationId: string,
    messageId: string,
    userId?: string,
    guestSessionId?: string,
    role: string = 'patient',
  ): Promise<HealthcareGraphResult> {
    if (!this.graph) {
      throw new Error('Healthcare graph not initialized');
    }

    // Create initial state
    const initialState = createInitialState({
      userMessage: message,
      conversationId,
      messageId,
      userId: userId || null,
      guestSessionId: guestSessionId || null,
      role: role as Role,
    });

    try {
      // Run the graph
      const result = await this.graph.invoke(initialState);

      // Log completion
      await this.loggingService.logDecision({
        conversationId,
        action: 'graph_completed',
        reasoning: `Completed with ${result.iteration} iterations, tools used: ${result.toolsUsed.join(', ') || 'none'}`,
        messageId,
      });

      return {
        response: result.finalResponse,
        agentType: result.currentAgent,
        toolsUsed: result.toolsUsed,
        requiresHandoff: result.requiresHandoff,
        handoffReason: result.handoffReason,
        triageResult: result.triageResult,
        safetyTriggered: result.safetyTriggered,
        riskScore: result.riskScore,
      };
    } catch (error) {
      await this.loggingService.logError({
        conversationId,
        error: (error as Error).message,
      });

      throw error;
    }
  }

  /**
   * Update tool context (e.g., when user/conversation changes)
   */
  updateToolContext(context: ToolContext): void {
    this.toolContext = context;

    const toolServices = {
      handoffService: this.handoffService,
      triageService: this.triageService,
      appointmentsService: this.appointmentsService,
      ragService: this.ragService,
      knowledgeBaseService: this.knowledgeBaseService,
      followUpService: this.followUpService,
      consentService: this.consentService,
      memoryService: this.memoryService,
    };

    this.tools = createAllHealthcareTools(
      toolServices,
      () => this.toolContext!,
    );
  }

  /**
   * Get the compiled graph (for debugging/inspection)
   */
  getGraph(): CompiledStateGraph<
    HealthcareState,
    Partial<HealthcareState>,
    string
  > | null {
    return this.graph;
  }
}

/**
 * Result from healthcare graph processing
 */
export interface HealthcareGraphResult {
  response: string;
  agentType: HealthcareAgentType | null;
  toolsUsed: string[];
  requiresHandoff: boolean;
  handoffReason: string | null;
  triageResult?: {
    triageLevel: string;
    suggestedDepartment: string;
    canScheduleAppointment: boolean;
  } | null;
  safetyTriggered: boolean;
  riskScore: number;
}
