import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KnowledgeDocument } from './entities/knowledge-document.entity';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

@Injectable()
export class RagService {
  private readonly logger = new Logger(RagService.name);
  private openai: OpenAI;

  constructor(
    @InjectRepository(KnowledgeDocument)
    private docRepo: Repository<KnowledgeDocument>,
    private configService: ConfigService,
  ) {
    this.openai = new OpenAI({
      apiKey: this.configService.get<string>('openai.apiKey'),
    });
  }

  async addDocument(
    title: string,
    content: string,
    category: string,
    metadata?: any,
  ): Promise<KnowledgeDocument> {
    let embedding: number[] | null = null;

    try {
      embedding = await this.generateEmbedding(`${title} ${content}`);
    } catch (error) {
      this.logger.warn(`Failed to generate embedding for document: ${title}`);
    }

    const docData = {
      title,
      content,
      category,
      embedding: embedding ? JSON.stringify(embedding) : undefined,
      metadata: metadata ? JSON.stringify(metadata) : undefined,
    } as Partial<KnowledgeDocument>;

    const doc = this.docRepo.create(docData);
    return this.docRepo.save(doc);
  }

  async search(
    query: string,
    limit: number = 5,
    category?: string,
  ): Promise<any> {
    try {
      // Try vector search first
      const queryEmbedding = await this.generateEmbedding(query);
      const results = await this.vectorSearch(queryEmbedding, limit, category);

      if (results.length > 0) {
        return {
          success: true,
          results: results.map((r) => ({
            title: r.title,
            content: r.content,
            category: r.category,
            relevanceScore: r.score,
          })),
          message: `Found ${results.length} relevant documents`,
        };
      }
    } catch (error) {
      this.logger.warn(
        `Vector search failed, falling back to text search: ${error.message}`,
      );
    }

    // Fallback to text search
    return this.textSearch(query, limit, category);
  }

  private async vectorSearch(
    queryEmbedding: number[],
    limit: number,
    category?: string,
  ): Promise<Array<KnowledgeDocument & { score: number }>> {
    let docs: KnowledgeDocument[];

    if (category) {
      docs = await this.docRepo.find({
        where: { category, isActive: true },
      });
    } else {
      docs = await this.docRepo.find({ where: { isActive: true } });
    }

    // Calculate cosine similarity for each document
    const scored = docs
      .filter((doc) => doc.embedding)
      .map((doc) => {
        const docEmbedding = JSON.parse(doc.embedding) as number[];
        const score = this.cosineSimilarity(queryEmbedding, docEmbedding);
        return { ...doc, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    return scored;
  }

  private async textSearch(
    query: string,
    limit: number,
    category?: string,
  ): Promise<any> {
    const queryBuilder = this.docRepo
      .createQueryBuilder('doc')
      .where('doc.isActive = :active', { active: true });

    if (category) {
      queryBuilder.andWhere('doc.category = :category', { category });
    }

    // Simple text matching
    const words = query
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 2);
    if (words.length > 0) {
      const conditions = words.map((word, i) => {
        queryBuilder.setParameter(`word${i}`, `%${word}%`);
        return `(LOWER(doc.title) LIKE :word${i} OR LOWER(doc.content) LIKE :word${i})`;
      });
      queryBuilder.andWhere(`(${conditions.join(' OR ')})`);
    }

    const results = await queryBuilder.take(limit).getMany();

    return {
      success: true,
      results: results.map((r) => ({
        title: r.title,
        content: r.content,
        category: r.category,
      })),
      message: `Found ${results.length} relevant documents`,
    };
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }

    const denominator = Math.sqrt(normA) * Math.sqrt(normB);
    return denominator === 0 ? 0 : dotProduct / denominator;
  }

  private async generateEmbedding(text: string): Promise<number[]> {
    const model =
      this.configService.get<string>('openai.embeddingModel') ||
      'text-embedding-3-small';
    const response = await this.openai.embeddings.create({
      model,
      input: text.substring(0, 8000), // Truncate to fit token limits
    });
    return response.data[0].embedding;
  }

  async getAllDocuments(): Promise<KnowledgeDocument[]> {
    return this.docRepo.find({
      select: ['id', 'title', 'category', 'isActive', 'createdAt'],
      order: { createdAt: 'DESC' },
    });
  }

  async deleteDocument(id: string): Promise<void> {
    await this.docRepo.delete(id);
  }
}
