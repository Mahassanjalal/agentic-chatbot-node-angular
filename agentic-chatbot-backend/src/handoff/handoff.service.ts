import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HumanHandoff } from './entities/human-handoff.entity';

@Injectable()
export class HandoffService {
  private readonly logger = new Logger(HandoffService.name);

  constructor(
    @InjectRepository(HumanHandoff)
    private handoffRepo: Repository<HumanHandoff>,
  ) {}

  async createHandoff(data: {
    conversationId: string;
    userId?: string;
    reason: string;
    agentSummary?: string;
    priority?: string;
  }): Promise<any> {
    const handoff = this.handoffRepo.create({
      conversationId: data.conversationId,
      userId: data.userId,
      reason: data.reason,
      agentSummary: data.agentSummary,
      status: 'pending',
      priority: data.priority || 'medium',
    });

    const saved = await this.handoffRepo.save(handoff);

    this.logger.log(
      `Human handoff created: ${saved.id} for conversation ${data.conversationId}`,
    );

    return {
      success: true,
      data: { handoffId: saved.id, status: saved.status },
      message:
        'Your request has been escalated to a human agent. A team member will be with you shortly. Your handoff reference ID is: ' +
        saved.id,
    };
  }

  async getPendingHandoffs(): Promise<HumanHandoff[]> {
    return this.handoffRepo.find({
      where: { status: 'pending' },
      order: { createdAt: 'ASC' },
    });
  }

  async assignHandoff(id: string, agentId: string): Promise<HumanHandoff> {
    const handoff = await this.handoffRepo.findOne({ where: { id } });
    if (!handoff) throw new Error('Handoff not found');

    handoff.assignedAgent = agentId;
    handoff.status = 'assigned';
    return this.handoffRepo.save(handoff);
  }

  async resolveHandoff(id: string, resolution: string): Promise<HumanHandoff> {
    const handoff = await this.handoffRepo.findOne({ where: { id } });
    if (!handoff) throw new Error('Handoff not found');

    handoff.status = 'resolved';
    handoff.resolution = resolution;
    return this.handoffRepo.save(handoff);
  }

  async getAllHandoffs(): Promise<HumanHandoff[]> {
    return this.handoffRepo.find({ order: { createdAt: 'DESC' } });
  }
}
