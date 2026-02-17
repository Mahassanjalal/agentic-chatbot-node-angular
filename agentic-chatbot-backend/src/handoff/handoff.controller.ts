import { Controller, Get, Post, Param, Body, UseGuards } from '@nestjs/common';
import { HandoffService } from './handoff.service';
import { JwtAuthGuard, RolesGuard } from '../common/guards';
import { Roles } from '../common/decorators';
import { Role } from '../common/enums';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('handoffs')
export class HandoffController {
  constructor(private handoffService: HandoffService) {}

  @Get()
  @Roles(Role.ADMIN, Role.AGENT)
  async getAllHandoffs() {
    return this.handoffService.getAllHandoffs();
  }

  @Get('pending')
  @Roles(Role.ADMIN, Role.AGENT)
  async getPendingHandoffs() {
    return this.handoffService.getPendingHandoffs();
  }

  @Post(':id/assign')
  @Roles(Role.ADMIN, Role.AGENT)
  async assignHandoff(
    @Param('id') id: string,
    @Body('agentId') agentId: string,
  ) {
    return this.handoffService.assignHandoff(id, agentId);
  }

  @Post(':id/resolve')
  @Roles(Role.ADMIN, Role.AGENT)
  async resolveHandoff(
    @Param('id') id: string,
    @Body('resolution') resolution: string,
  ) {
    return this.handoffService.resolveHandoff(id, resolution);
  }
}
