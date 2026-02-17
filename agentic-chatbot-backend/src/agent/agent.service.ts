import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatOpenAI } from '@langchain/openai';
import { OpenAIEmbeddings } from '@langchain/openai';
import {
  AIMessage,
  BaseMessage,
  HumanMessage,
  SystemMessage,
  ToolMessage,
} from '@langchain/core/messages';
import { DynamicStructuredTool } from '@langchain/core/tools';

/**
 * LangChain-based Agent Service
 * Provides ChatOpenAI model and embeddings for the healthcare agent system
 */
@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);
  private chatModel: ChatOpenAI;
  private embeddings: OpenAIEmbeddings;

  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>('openai.apiKey');
    const model = this.configService.get<string>('openai.model') || 'gpt-4o';
    const temperature =
      this.configService.get<number>('agent.temperature') ?? 0.3;

    // Initialize ChatOpenAI
    this.chatModel = new ChatOpenAI({
      openAIApiKey: apiKey,
      modelName: model,
      temperature,
      maxTokens: 2048,
    });

    // Initialize Embeddings
    this.embeddings = new OpenAIEmbeddings({
      openAIApiKey: apiKey,
      modelName:
        this.configService.get<string>('openai.embeddingModel') ||
        'text-embedding-3-small',
    });
  }

  /**
   * Get the ChatOpenAI model instance
   */
  getModel(): ChatOpenAI {
    return this.chatModel;
  }

  /**
   * Get a model instance with tools bound
   */
  getModelWithTools(tools: DynamicStructuredTool[]): ChatOpenAI {
    if (tools.length === 0) {
      return this.chatModel;
    }
    return this.chatModel.bindTools(tools) as ChatOpenAI;
  }

  /**
   * Invoke the model with messages
   */
  async invoke(messages: BaseMessage[]): Promise<AIMessage> {
    try {
      const response = await this.chatModel.invoke(messages);
      return response as AIMessage;
    } catch (error) {
      this.logger.error(`LangChain invoke error: ${error instanceof Error ? error.message : String(error)}`);
      throw error;
    }
  }

  /**
   * Invoke the model with tools
   */
  async invokeWithTools(
    messages: BaseMessage[],
    tools: DynamicStructuredTool[],
  ): Promise<AIMessage> {
    try {
      const modelWithTools = this.getModelWithTools(tools);
      const response = await modelWithTools.invoke(messages);
      return response as AIMessage;
    } catch (error) {
      this.logger.error(`LangChain invoke with tools error: ${error instanceof Error ? error.message : String(error)}`);
      throw error;
    }
  }

  /**
   * Generate embeddings for text
   */
  async generateEmbedding(text: string): Promise<number[]> {
    try {
      const embedding = await this.embeddings.embedQuery(text);
      return embedding;
    } catch (error) {
      this.logger.error(`Embedding generation error: ${error instanceof Error ? error.message : String(error)}`);
      throw error;
    }
  }

  /**
   * Generate embeddings for multiple texts
   */
  async generateEmbeddings(texts: string[]): Promise<number[][]> {
    try {
      const embeddings = await this.embeddings.embedDocuments(texts);
      return embeddings;
    } catch (error) {
      this.logger.error(`Batch embedding generation error: ${error instanceof Error ? error.message : String(error)}`);
      throw error;
    }
  }

  /**
   * Generate a conversation title
   */
  async generateTitle(userMessage: string): Promise<string> {
    try {
      const titleModel = new ChatOpenAI({
        openAIApiKey: this.configService.get<string>('openai.apiKey'),
        modelName: 'gpt-4o-mini',
        temperature: 0.5,
        maxTokens: 20,
      });

      const response = await titleModel.invoke([
        new SystemMessage(
          'Generate a very short title (max 6 words) for a conversation that starts with the following message. Return only the title, no quotes.',
        ),
        new HumanMessage(userMessage),
      ]);

      return (response.content as string).trim() || 'New Conversation';
    } catch {
      return userMessage.substring(0, 50);
    }
  }

  /**
   * Convert plain objects to LangChain message types
   * Useful for reconstructing messages from database/cache
   */
  convertToMessages(
    messages: Array<{
      role: string;
      content: string;
      tool_call_id?: string;
      tool_calls?: any[];
    }>,
  ): BaseMessage[] {
    return messages.map((msg) => {
      switch (msg.role) {
        case 'system':
          return new SystemMessage(msg.content);
        case 'user':
        case 'human':
          return new HumanMessage(msg.content);
        case 'assistant':
        case 'ai': {
          const aiMsg = new AIMessage(msg.content);
          if (msg.tool_calls) {
            aiMsg.tool_calls = msg.tool_calls;
          }
          return aiMsg;
        }
        case 'tool':
          return new ToolMessage({
            content: msg.content,
            tool_call_id: msg.tool_call_id || '',
          });
        default:
          return new HumanMessage(msg.content);
      }
    });
  }

  /**
   * Legacy method: Chat with tools using plain objects (for backward compatibility)
   * @deprecated Use invokeWithTools with BaseMessage[] instead
   */
  async chatWithTools(
    messages: Array<{
      role: string;
      content: string;
      tool_calls?: any[];
      tool_call_id?: string;
    }>,
    tools: Array<{
      type: string;
      function: { name: string; description: string; parameters: any };
    }>,
  ): Promise<{
    content: string | null;
    toolCalls: Array<{ id: string; name: string; arguments: any }> | null;
  }> {
    const baseMessages = this.convertToMessages(messages);

    // Create minimal tool-like objects for binding
    const toolBindings = tools.map((t) => ({
      name: t.function.name,
      description: t.function.description,
      schema: t.function.parameters,
    }));

    try {
      const modelWithTools =
        toolBindings.length > 0
          ? this.chatModel.bind({ tools: toolBindings as unknown as DynamicStructuredTool[] })
          : this.chatModel;

      const response = await modelWithTools.invoke(baseMessages);
      const aiResponse = response as AIMessage;

      return {
        content:
          typeof aiResponse.content === 'string' ? aiResponse.content : null,
        toolCalls:
          aiResponse.tool_calls?.map((tc) => ({
            id: tc.id || '',
            name: tc.name,
            arguments: tc.args,
          })) || null,
      };
    } catch (error) {
      this.logger.error(`Legacy chatWithTools error: ${error instanceof Error ? error.message : String(error)}`);
      throw error;
    }
  }
}
