import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { TicketsService } from './tickets.service';
import { JwtAuthGuard, RolesGuard } from '../common/guards';
import { Roles, CurrentUser } from '../common/decorators';
import { Role } from '../common/enums';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('tickets')
export class TicketsController {
  constructor(private ticketsService: TicketsService) {}

  @Get()
  async getTickets(@CurrentUser() user: any) {
    if (user.role === Role.ADMIN || user.role === Role.AGENT) {
      return this.ticketsService.findAll();
    }
    return this.ticketsService.getUserTickets(user.id);
  }

  @Get(':ticketNumber')
  async getTicket(@Param('ticketNumber') ticketNumber: string) {
    return this.ticketsService.getTicketByNumber(ticketNumber);
  }
}
