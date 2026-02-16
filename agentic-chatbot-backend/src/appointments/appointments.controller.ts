import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { AppointmentsService } from './appointments.service';
import { JwtAuthGuard, RolesGuard } from '../common/guards';
import { Roles, CurrentUser } from '../common/decorators';
import { Role } from '../common/enums';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('appointments')
export class AppointmentsController {
  constructor(private appointmentsService: AppointmentsService) {}

  @Get()
  @Roles(Role.USER, Role.ADMIN, Role.AGENT)
  async getUserAppointments(@CurrentUser() user: any) {
    if (user.role === Role.ADMIN || user.role === Role.AGENT) {
      return this.appointmentsService.findAll();
    }
    return this.appointmentsService.getUserAppointments(user.id);
  }

  @Get(':id')
  async getAppointment(@Param('id') id: string) {
    return this.appointmentsService.getAppointment(id);
  }

  @Post(':id/confirm')
  @Roles(Role.ADMIN, Role.AGENT)
  async confirmAppointment(@Param('id') id: string) {
    return this.appointmentsService.confirm(id);
  }

  @Post(':id/cancel')
  async cancelAppointment(@Param('id') id: string) {
    return this.appointmentsService.cancelAppointment(id);
  }
}
