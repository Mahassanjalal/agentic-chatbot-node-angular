import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);
  private openai: OpenAI;

  constructor(private configService: ConfigService) {
    this.openai = new OpenAI({
      apiKey: this.configService.get<string>('openai.apiKey'),
    });
  }

  async chat(
    messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[],
    tools?: OpenAI.Chat.Completions.ChatCompletionTool[],
    temperature?: number,
  ): Promise<OpenAI.Chat.Completions.ChatCompletion> {
    const model = this.configService.get<string>('openai.model') || 'gpt-4o';
    const temp = temperature ?? this.configService.get<number>('agent.temperature') ?? 0.3;

    try {
      const params: OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming = {
        model,
        messages,
        temperature: temp,
        max_tokens: 2048,
      };

      if (tools && tools.length > 0) {
        params.tools = tools;
        params.tool_choice = 'auto';
      }

      return await this.openai.chat.completions.create(params);
    } catch (error) {
      this.logger.error(`OpenAI API error: ${error.message}`);
      throw error;
    }
  }

  async generateEmbedding(text: string): Promise<number[]> {
    const model = this.configService.get<string>('openai.embeddingModel') || 'text-embedding-3-small';

    try {
      const response = await this.openai.embeddings.create({
        model,
        input: text,
      });
      return response.data[0].embedding;
    } catch (error) {
      this.logger.error(`Embedding generation error: ${error.message}`);
      throw error;
    }
  }

  async generateTitle(userMessage: string): Promise<string> {
    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'Generate a very short title (max 6 words) for a conversation that starts with the following message. Return only the title, no quotes.',
          },
          { role: 'user', content: userMessage },
        ],
        temperature: 0.5,
        max_tokens: 20,
      });
      return response.choices[0]?.message?.content?.trim() || 'New Conversation';
    } catch {
      return userMessage.substring(0, 50);
    }
  }
}
