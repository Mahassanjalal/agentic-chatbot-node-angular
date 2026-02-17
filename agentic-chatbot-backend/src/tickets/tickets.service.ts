import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Ticket } from './entities/ticket.entity';
import { TicketStatus, TicketPriority } from '../common/enums';

@Injectable()
export class TicketsService {
  private readonly logger = new Logger(TicketsService.name);
  private ticketCounter = 1000;

  constructor(
    @InjectRepository(Ticket)
    private ticketRepo: Repository<Ticket>,
  ) {
    this.initCounter();
  }

  private async initCounter() {
    const lastTicket = await this.ticketRepo
      .createQueryBuilder('ticket')
      .orderBy('ticket.createdAt', 'DESC')
      .getOne();

    if (lastTicket) {
      const num = parseInt(lastTicket.ticketNumber.replace('TKT-', ''), 10);
      if (!isNaN(num)) this.ticketCounter = num;
    }
  }

  private generateTicketNumber(): string {
    this.ticketCounter++;
    return `TKT-${this.ticketCounter.toString().padStart(4, '0')}`;
  }

  async createTicket(data: {
    userId?: string;
    guestEmail?: string;
    conversationId?: string;
    subject: string;
    description: string;
    category?: string;
    priority?: string;
  }): Promise<any> {
    const ticketNumber = this.generateTicketNumber();

    const ticket = this.ticketRepo.create({
      ticketNumber,
      userId: data.userId,
      guestEmail: data.guestEmail,
      conversationId: data.conversationId,
      subject: data.subject,
      description: data.description,
      category: data.category,
      priority: (data.priority as TicketPriority) || TicketPriority.MEDIUM,
      status: TicketStatus.OPEN,
      comments: JSON.stringify([
        {
          author: 'system',
          content: 'Ticket created',
          timestamp: new Date().toISOString(),
        },
      ]),
    });

    const saved = await this.ticketRepo.save(ticket);

    return {
      success: true,
      data: {
        ticketNumber: saved.ticketNumber,
        subject: saved.subject,
        status: saved.status,
        priority: saved.priority,
        category: saved.category,
      },
      message: `Support ticket ${saved.ticketNumber} has been created successfully. Subject: "${saved.subject}". Priority: ${saved.priority}. You can check the status anytime by providing this ticket number.`,
    };
  }

  async getTicketByNumber(ticketNumber: string): Promise<any> {
    const ticket = await this.ticketRepo.findOne({ where: { ticketNumber } });
    if (!ticket) {
      return { success: false, message: `Ticket ${ticketNumber} not found` };
    }

    const comments = ticket.comments ? JSON.parse(ticket.comments) : [];

    return {
      success: true,
      data: {
        ticketNumber: ticket.ticketNumber,
        subject: ticket.subject,
        description: ticket.description,
        status: ticket.status,
        priority: ticket.priority,
        category: ticket.category,
        resolution: ticket.resolution,
        createdAt: ticket.createdAt,
        updatedAt: ticket.updatedAt,
        commentCount: comments.length,
        lastComment: comments[comments.length - 1],
      },
      message: `Ticket ${ticket.ticketNumber}: "${ticket.subject}" - Status: ${ticket.status}, Priority: ${ticket.priority}. Created: ${ticket.createdAt.toISOString()}`,
    };
  }

  async updateTicket(
    ticketNumber: string,
    data: {
      comment?: string;
      status?: string;
      resolution?: string;
    },
  ): Promise<any> {
    const ticket = await this.ticketRepo.findOne({ where: { ticketNumber } });
    if (!ticket) {
      return { success: false, message: `Ticket ${ticketNumber} not found` };
    }

    if (data.status) {
      ticket.status = data.status as TicketStatus;
    }

    if (data.resolution) {
      ticket.resolution = data.resolution;
    }

    if (data.comment) {
      const comments = ticket.comments ? JSON.parse(ticket.comments) : [];
      comments.push({
        author: 'agent',
        content: data.comment,
        timestamp: new Date().toISOString(),
      });
      ticket.comments = JSON.stringify(comments);
    }

    await this.ticketRepo.save(ticket);

    return {
      success: true,
      message: `Ticket ${ticketNumber} has been updated. ${data.status ? `Status changed to: ${data.status}.` : ''} ${data.comment ? 'Comment added.' : ''}`,
    };
  }

  async getUserTickets(userId: string): Promise<Ticket[]> {
    return this.ticketRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  async findAll(): Promise<Ticket[]> {
    return this.ticketRepo.find({ order: { createdAt: 'DESC' } });
  }
}
