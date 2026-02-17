import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, LessThan } from 'typeorm';
import { Memory } from './entities/memory.entity';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class MemoryService {
  private readonly logger = new Logger(MemoryService.name);

  constructor(
    @InjectRepository(Memory)
    private memoryRepo: Repository<Memory>,
    private configService: ConfigService,
  ) {}

  async saveShortTermMemory(
    userId: string,
    key: string,
    value: string,
  ): Promise<any> {
    const ttl =
      this.configService.get<number>('memory.shortTermTtl') || 3600000;
    const expiresAt = new Date(Date.now() + ttl);

    // Upsert: update if exists, create if not
    const existing = await this.memoryRepo.findOne({
      where: { userId, key, type: 'short_term' },
    });

    if (existing) {
      existing.value = value;
      existing.expiresAt = expiresAt;
      await this.memoryRepo.save(existing);
    } else {
      const memory = this.memoryRepo.create({
        userId,
        key,
        value,
        type: 'short_term',
        expiresAt,
      });
      await this.memoryRepo.save(memory);
    }

    return { success: true, message: 'Short-term memory saved' };
  }

  async saveLongTermMemory(
    userId: string,
    key: string,
    value: string,
    category?: string,
  ): Promise<any> {
    const maxPerUser =
      this.configService.get<number>('memory.longTermMaxPerUser') || 500;

    // Check memory limit
    const count = await this.memoryRepo.count({
      where: { userId, type: 'long_term' },
    });

    if (count >= maxPerUser) {
      // Remove oldest memory
      const oldest = await this.memoryRepo.findOne({
        where: { userId, type: 'long_term' },
        order: { createdAt: 'ASC' },
      });
      if (oldest) await this.memoryRepo.remove(oldest);
    }

    // Upsert
    const existing = await this.memoryRepo.findOne({
      where: { userId, key, type: 'long_term' },
    });

    if (existing) {
      existing.value = value;
      existing.category = category || existing.category;
      await this.memoryRepo.save(existing);
    } else {
      const memory = this.memoryRepo.create({
        userId,
        key,
        value,
        type: 'long_term',
        category: category || 'general',
        importance: 1.0,
      });
      await this.memoryRepo.save(memory);
    }

    return {
      success: true,
      message: `Remembered: "${key}" = "${value}"`,
    };
  }

  async getShortTermMemory(userId: string): Promise<Record<string, any>> {
    // Clean expired memories first
    await this.cleanExpiredMemories();

    const memories = await this.memoryRepo.find({
      where: {
        userId,
        type: 'short_term',
        expiresAt: MoreThan(new Date()),
      },
      order: { createdAt: 'DESC' },
      take: 20,
    });

    const result: Record<string, any> = {};
    for (const mem of memories) {
      try {
        result[mem.key] = JSON.parse(mem.value);
      } catch {
        result[mem.key] = mem.value;
      }
    }
    return result;
  }

  async getLongTermMemory(userId: string): Promise<Record<string, any>> {
    const memories = await this.memoryRepo.find({
      where: { userId, type: 'long_term' },
      order: { importance: 'DESC', createdAt: 'DESC' },
      take: 50,
    });

    const result: Record<string, any> = {};
    for (const mem of memories) {
      result[mem.key] = {
        value: mem.value,
        category: mem.category,
        rememberedAt: mem.createdAt,
      };
    }
    return result;
  }

  async getMemoryByKey(userId: string, key: string): Promise<any> {
    const memory = await this.memoryRepo.findOne({
      where: { userId, key },
    });

    if (!memory) {
      return { success: false, message: `No memory found for key: "${key}"` };
    }

    return {
      success: true,
      data: { key: memory.key, value: memory.value, category: memory.category },
      message: `Recalled: "${memory.key}" = "${memory.value}"`,
    };
  }

  async clearShortTermMemory(userId: string): Promise<void> {
    await this.memoryRepo.delete({ userId, type: 'short_term' });
  }

  async clearAllMemory(userId: string): Promise<void> {
    await this.memoryRepo.delete({ userId });
  }

  private async cleanExpiredMemories(): Promise<void> {
    await this.memoryRepo.delete({
      type: 'short_term',
      expiresAt: LessThan(new Date()),
    });
  }
}
