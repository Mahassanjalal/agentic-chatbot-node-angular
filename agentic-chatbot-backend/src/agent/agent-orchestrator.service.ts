import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AgentService } from './agent.service';
import { RagService } from '../rag/rag.service';
import { MemoryService } from '../memory/memory.service';
import { LoggingService } from '../logging/logging.service';
import { AppointmentsService } from '../appointments/appointments.service';
import { TicketsService } from '../tickets/tickets.service';
import { HandoffService } from '../handoff/handoff.service';
import { KnowledgeBaseService } from '../knowledge-base/knowledge-base.service';
import { Role } from '../common/enums';
import OpenAI from 'openai';

export interface ProcessMessageInput {
  conversationId: string;
  userId: string;
  role: Role;
  content: string;
  isGuest: boolean;
}

export interface AgentResponse {
  content: string;
  toolCalls?: any[];
  toolResults?: any[];
  requiresHandoff: boolean;
  handoffReason?: string;
}

@Injectable()
export class AgentOrchestratorService {
  private readonly logger = new Logger(AgentOrchestratorService.name);

  constructor(
    private agentService: AgentService,
    private ragService: RagService,
    private memoryService: MemoryService,
    private loggingService: LoggingService,
    private appointmentsService: AppointmentsService,
    private ticketsService: TicketsService,
    private handoffService: HandoffService,
    private knowledgeBaseService: KnowledgeBaseService,
    private configService: ConfigService,
  ) {}

  async processMessage(input: ProcessMessageInput): Promise<AgentResponse> {
    const startTime = Date.now();
    const maxIterations = this.configService.get<number>('agent.maxIterations') || 10;

    try {
      // Step 1: Load context
      const context = await this.buildContext(input);

      // Step 2: Get available tools based on role
      const tools = this.getToolsForRole(input.role);

      // Step 3: Build messages array
      const messages = this.buildMessages(context, input);

      // Step 4: Agent loop - iterative tool calling
      let iteration = 0;
      let allToolCalls: any[] = [];
      let allToolResults: any[] = [];
      let currentMessages = [...messages];

      while (iteration < maxIterations) {
        iteration++;

        // Log the decision point
        await this.loggingService.logDecision({
          conversationId: input.conversationId,
          action: 'llm_call',
          reasoning: `Iteration ${iteration}: Sending ${currentMessages.length} messages with ${tools.length} tools`,
          userId: input.userId,
          userRole: input.role,
        });

        const completion = await this.agentService.chat(currentMessages, tools);
        const choice = completion.choices[0];
        const assistantMessage = choice.message;

        // If the model wants to call tools
        if (assistantMessage.tool_calls && assistantMessage.tool_calls.length > 0) {
          // Add assistant message with tool calls
          currentMessages.push(assistantMessage);

          // Execute each tool call
          for (const toolCall of assistantMessage.tool_calls) {
            const toolStartTime = Date.now();
            const toolName = toolCall.function.name;
            const toolArgs = JSON.parse(toolCall.function.arguments);

            this.logger.log(`Executing tool: ${toolName} with args: ${JSON.stringify(toolArgs)}`);

            // Log tool call
            await this.loggingService.logToolCall({
              conversationId: input.conversationId,
              toolName,
              input: toolArgs,
              userId: input.userId,
              userRole: input.role,
            });

            // Execute the tool
            const result = await this.executeTool(toolName, toolArgs, input);

            const toolDuration = Date.now() - toolStartTime;

            // Log tool result
            await this.loggingService.logToolResult({
              conversationId: input.conversationId,
              toolName,
              output: result,
              duration: toolDuration,
              success: result.success,
              userId: input.userId,
              userRole: input.role,
            });

            allToolCalls.push({ name: toolName, args: toolArgs });
            allToolResults.push({ name: toolName, result });

            // Add tool result message
            currentMessages.push({
              role: 'tool' as const,
              tool_call_id: toolCall.id,
              content: JSON.stringify(result),
            });
          }

          // Continue the loop to let the model process tool results
          continue;
        }

        // If no tool calls, we have the final response
        const responseContent = assistantMessage.content || 'I apologize, I was unable to generate a response.';

        // Check if human handoff is needed
        const needsHandoff = this.checkHandoffNeeded(responseContent, allToolResults);

        if (needsHandoff) {
          const handoff = await this.handoffService.createHandoff({
            conversationId: input.conversationId,
            userId: input.isGuest ? null : input.userId,
            reason: 'Agent determined human assistance is needed',
            agentSummary: responseContent,
          });

          await this.loggingService.logDecision({
            conversationId: input.conversationId,
            action: 'handoff',
            reasoning: 'Query requires human intervention',
            userId: input.userId,
            userRole: input.role,
          });
        }

        // Step 5: Update memory
        await this.updateMemory(input, responseContent);

        // Log completion
        await this.loggingService.logDecision({
          conversationId: input.conversationId,
          action: 'respond',
          reasoning: `Completed in ${iteration} iterations, ${Date.now() - startTime}ms`,
          userId: input.userId,
          userRole: input.role,
        });

        return {
          content: responseContent,
          toolCalls: allToolCalls.length > 0 ? allToolCalls : undefined,
          toolResults: allToolResults.length > 0 ? allToolResults : undefined,
          requiresHandoff: needsHandoff,
          handoffReason: needsHandoff ? 'Agent requires human assistance for this query' : undefined,
        };
      }

      // Max iterations reached
      this.logger.warn(`Max iterations (${maxIterations}) reached for conversation ${input.conversationId}`);
      return {
        content: 'I apologize, but I wasn\'t able to fully process your request. Let me connect you with a human agent who can help.',
        requiresHandoff: true,
        handoffReason: 'Max agent iterations reached',
        toolCalls: allToolCalls,
        toolResults: allToolResults,
      };

    } catch (error) {
      this.logger.error(`Agent processing error: ${error.message}`, error.stack);

      await this.loggingService.logError({
        conversationId: input.conversationId,
        error: error.message,
        userId: input.userId,
        userRole: input.role,
      });

      return {
        content: 'I apologize, but I encountered an error processing your request. Please try again or contact support.',
        requiresHandoff: false,
      };
    }
  }

  private async buildContext(input: ProcessMessageInput) {
    // Retrieve relevant knowledge
    const ragLimit = this.getRagLimit(input.role);
    const relevantDocs = await this.ragService.search(input.content, ragLimit);

    // Retrieve user memories
    const shortTermMemory = await this.memoryService.getShortTermMemory(input.userId);
    const longTermMemory = await this.memoryService.getLongTermMemory(input.userId);

    return { relevantDocs, shortTermMemory, longTermMemory };
  }

  private buildMessages(
    context: any,
    input: ProcessMessageInput,
  ): OpenAI.Chat.Completions.ChatCompletionMessageParam[] {
    const systemPrompt = this.buildSystemPrompt(input.role, context);

    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      { role: 'system', content: systemPrompt },
    ];

    // Add memory context if available
    if (context.longTermMemory && Object.keys(context.longTermMemory).length > 0) {
      messages.push({
        role: 'system',
        content: `User memory context (things you remember about this user):\n${JSON.stringify(context.longTermMemory, null, 2)}`,
      });
    }

    // Add user message
    messages.push({ role: 'user', content: input.content });

    return messages;
  }

  private buildSystemPrompt(role: Role, context: any): string {
    const knowledgeContext = context.relevantDocs?.length > 0
      ? `\n\nRelevant Organization Knowledge:\n${context.relevantDocs.map((d: any) => `- ${d.title}: ${d.content}`).join('\n')}`
      : '';

    return `You are an intelligent AI assistant for our organization. You help users with:
1. Answering questions about organization rules, regulations, and policies
2. Booking appointments (for both registered users and guests)
3. Creating and tracking support tickets for issues
4. Guiding users through organizational processes
5. Resolving queries and following up on tickets

IMPORTANT BEHAVIORAL RULES:
- Always be professional, helpful, and empathetic
- If you cannot answer a question or it's outside your domain knowledge, use the request_human_handoff tool
- Log important decisions and reasoning
- For guest users, collect necessary contact information before booking appointments or creating tickets
- For registered users, leverage their stored information
- Remember important details about users for future interactions using the remember_user_info tool
- If a user seems frustrated or the issue is complex, proactively offer human handoff
- Always provide ticket numbers and appointment references for tracking
- Be concise but thorough in your responses

USER CONTEXT:
- Role: ${role}
- Access Level: ${this.getAccessDescription(role)}
${knowledgeContext}

Current date and time: ${new Date().toISOString()}`;
  }

  private getAccessDescription(role: Role): string {
    switch (role) {
      case Role.ADMIN:
        return 'Full access - can manage knowledge base, view all tickets, all appointments, and system logs';
      case Role.AGENT:
        return 'Agent access - can handle handoffs, update tickets, manage appointments';
      case Role.USER:
        return 'Registered user - can book appointments, create/track tickets, full conversation history';
      case Role.GUEST:
        return 'Guest access - limited to basic queries, can book appointments with contact info, create basic tickets';
      default:
        return 'Standard access';
    }
  }

  private getToolsForRole(role: Role): OpenAI.Chat.Completions.ChatCompletionTool[] {
    const allTools = this.getAllTools();

    const roleToolAccess: Record<Role, string[]> = {
      [Role.GUEST]: [
        'search_knowledge',
        'book_appointment',
        'create_ticket',
        'get_org_rules',
        'request_human_handoff',
      ],
      [Role.USER]: [
        'search_knowledge',
        'book_appointment',
        'check_appointment',
        'cancel_appointment',
        'create_ticket',
        'check_ticket',
        'update_ticket',
        'get_org_rules',
        'request_human_handoff',
        'remember_user_info',
        'recall_user_info',
      ],
      [Role.AGENT]: [
        'search_knowledge',
        'book_appointment',
        'check_appointment',
        'cancel_appointment',
        'create_ticket',
        'check_ticket',
        'update_ticket',
        'get_org_rules',
        'remember_user_info',
        'recall_user_info',
      ],
      [Role.ADMIN]: allTools.map(t => (t.function as any).name),
    };

    const allowedToolNames = roleToolAccess[role] || roleToolAccess[Role.GUEST];
    return allTools.filter(t => allowedToolNames.includes((t.function as any).name));
  }

  private getAllTools(): OpenAI.Chat.Completions.ChatCompletionTool[] {
    return [
      {
        type: 'function',
        function: {
          name: 'search_knowledge',
          description: 'Search the organization knowledge base for information about rules, regulations, policies, procedures, and FAQs',
          parameters: {
            type: 'object',
            properties: {
              query: {
                type: 'string',
                description: 'The search query to find relevant information',
              },
              category: {
                type: 'string',
                enum: ['rules', 'regulations', 'faq', 'procedures', 'general'],
                description: 'Optional category to filter results',
              },
            },
            required: ['query'],
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'book_appointment',
          description: 'Book an appointment for the user. For guest users, name and email are required.',
          parameters: {
            type: 'object',
            properties: {
              date: { type: 'string', description: 'Appointment date in YYYY-MM-DD format' },
              time: { type: 'string', description: 'Appointment time in HH:mm format' },
              purpose: { type: 'string', description: 'Purpose of the appointment' },
              department: { type: 'string', description: 'Department for the appointment' },
              guestName: { type: 'string', description: 'Guest name (required for guest users)' },
              guestEmail: { type: 'string', description: 'Guest email (required for guest users)' },
              guestPhone: { type: 'string', description: 'Guest phone number (optional)' },
              notes: { type: 'string', description: 'Additional notes' },
            },
            required: ['date', 'time', 'purpose'],
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'check_appointment',
          description: 'Check the status of existing appointments for the user',
          parameters: {
            type: 'object',
            properties: {
              appointmentId: { type: 'string', description: 'Specific appointment ID to check' },
            },
            required: [],
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'cancel_appointment',
          description: 'Cancel an existing appointment',
          parameters: {
            type: 'object',
            properties: {
              appointmentId: { type: 'string', description: 'The appointment ID to cancel' },
              reason: { type: 'string', description: 'Reason for cancellation' },
            },
            required: ['appointmentId'],
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'create_ticket',
          description: 'Create a support ticket for an issue or problem',
          parameters: {
            type: 'object',
            properties: {
              subject: { type: 'string', description: 'Brief subject of the ticket' },
              description: { type: 'string', description: 'Detailed description of the issue' },
              category: { type: 'string', description: 'Category of the issue' },
              priority: {
                type: 'string',
                enum: ['low', 'medium', 'high', 'critical'],
                description: 'Priority level',
              },
              guestEmail: { type: 'string', description: 'Guest email for ticket tracking (guest users)' },
            },
            required: ['subject', 'description'],
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'check_ticket',
          description: 'Check the status of a support ticket',
          parameters: {
            type: 'object',
            properties: {
              ticketNumber: { type: 'string', description: 'The ticket number (e.g., TKT-1234)' },
            },
            required: ['ticketNumber'],
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'update_ticket',
          description: 'Add a comment or update to an existing ticket',
          parameters: {
            type: 'object',
            properties: {
              ticketNumber: { type: 'string', description: 'The ticket number' },
              comment: { type: 'string', description: 'Comment to add to the ticket' },
              status: {
                type: 'string',
                enum: ['open', 'in_progress', 'waiting_on_user', 'resolved', 'closed'],
                description: 'New status for the ticket',
              },
            },
            required: ['ticketNumber', 'comment'],
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'get_org_rules',
          description: 'Get specific organization rules and regulations by category',
          parameters: {
            type: 'object',
            properties: {
              category: {
                type: 'string',
                description: 'The category of rules to retrieve (e.g., attendance, leave, conduct, safety)',
              },
            },
            required: ['category'],
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'request_human_handoff',
          description: 'Request handoff to a human agent when the query is outside your domain knowledge or requires human interaction',
          parameters: {
            type: 'object',
            properties: {
              reason: { type: 'string', description: 'Reason for requesting human handoff' },
              priority: {
                type: 'string',
                enum: ['low', 'medium', 'high', 'urgent'],
                description: 'Priority of the handoff',
              },
              summary: { type: 'string', description: 'Summary of the conversation and issue for the human agent' },
            },
            required: ['reason', 'summary'],
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'remember_user_info',
          description: 'Remember important information about the user for future conversations (preferences, issues, context)',
          parameters: {
            type: 'object',
            properties: {
              key: { type: 'string', description: 'A descriptive key for the information (e.g., "preferred_department", "ongoing_issue")' },
              value: { type: 'string', description: 'The information to remember' },
              category: {
                type: 'string',
                enum: ['preferences', 'facts', 'context', 'interactions'],
                description: 'Category of the memory',
              },
            },
            required: ['key', 'value'],
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'recall_user_info',
          description: 'Recall previously stored information about the user',
          parameters: {
            type: 'object',
            properties: {
              key: { type: 'string', description: 'The key of the information to recall. Use "*" to get all memories.' },
            },
            required: ['key'],
          },
        },
      },
    ];
  }

  private async executeTool(
    toolName: string,
    args: any,
    input: ProcessMessageInput,
  ): Promise<any> {
    try {
      switch (toolName) {
        case 'search_knowledge':
          return await this.ragService.search(args.query, this.getRagLimit(input.role), args.category);

        case 'book_appointment':
          return await this.appointmentsService.createAppointment({
            userId: input.isGuest ? null : input.userId,
            guestName: args.guestName,
            guestEmail: args.guestEmail,
            guestPhone: args.guestPhone,
            date: args.date,
            time: args.time,
            purpose: args.purpose,
            department: args.department,
            notes: args.notes,
          });

        case 'check_appointment':
          if (args.appointmentId) {
            return await this.appointmentsService.getAppointment(args.appointmentId);
          }
          return await this.appointmentsService.getUserAppointments(input.userId);

        case 'cancel_appointment':
          return await this.appointmentsService.cancelAppointment(args.appointmentId, args.reason);

        case 'create_ticket':
          return await this.ticketsService.createTicket({
            userId: input.isGuest ? null : input.userId,
            guestEmail: args.guestEmail,
            conversationId: input.conversationId,
            subject: args.subject,
            description: args.description,
            category: args.category,
            priority: args.priority || 'medium',
          });

        case 'check_ticket':
          return await this.ticketsService.getTicketByNumber(args.ticketNumber);

        case 'update_ticket':
          return await this.ticketsService.updateTicket(args.ticketNumber, {
            comment: args.comment,
            status: args.status,
          });

        case 'get_org_rules':
          return await this.knowledgeBaseService.getRulesByCategory(args.category);

        case 'request_human_handoff':
          return await this.handoffService.createHandoff({
            conversationId: input.conversationId,
            userId: input.isGuest ? null : input.userId,
            reason: args.reason,
            agentSummary: args.summary,
            priority: args.priority,
          });

        case 'remember_user_info':
          return await this.memoryService.saveLongTermMemory(
            input.userId,
            args.key,
            args.value,
            args.category,
          );

        case 'recall_user_info':
          if (args.key === '*') {
            return await this.memoryService.getLongTermMemory(input.userId);
          }
          return await this.memoryService.getMemoryByKey(input.userId, args.key);

        default:
          return { success: false, message: `Unknown tool: ${toolName}` };
      }
    } catch (error) {
      this.logger.error(`Tool execution error (${toolName}): ${error.message}`);
      return { success: false, message: `Tool error: ${error.message}` };
    }
  }

  private getRagLimit(role: Role): number {
    const limits = {
      [Role.GUEST]: this.configService.get<number>('ragLimits.guest') || 3,
      [Role.USER]: this.configService.get<number>('ragLimits.user') || 5,
      [Role.AGENT]: this.configService.get<number>('ragLimits.admin') || 10,
      [Role.ADMIN]: this.configService.get<number>('ragLimits.admin') || 10,
    };
    return limits[role] || 3;
  }

  private checkHandoffNeeded(response: string, toolResults: any[]): boolean {
    // Check if any tool result explicitly requested handoff
    const handoffRequested = toolResults.some(
      (r) => r.name === 'request_human_handoff' && r.result?.success,
    );

    // Check response content for handoff indicators
    const handoffIndicators = [
      'connect you with a human',
      'transfer to a human agent',
      'human assistance required',
      'escalating to human',
    ];

    const responseIndicatesHandoff = handoffIndicators.some((indicator) =>
      response.toLowerCase().includes(indicator),
    );

    return handoffRequested || responseIndicatesHandoff;
  }

  private async updateMemory(input: ProcessMessageInput, response: string): Promise<void> {
    try {
      // Update short-term memory with conversation summary
      await this.memoryService.saveShortTermMemory(
        input.userId,
        `last_interaction_${input.conversationId}`,
        JSON.stringify({
          userMessage: input.content.substring(0, 200),
          agentResponse: response.substring(0, 200),
          timestamp: new Date().toISOString(),
        }),
      );
    } catch (error) {
      this.logger.warn(`Memory update failed: ${error.message}`);
    }
  }
}
