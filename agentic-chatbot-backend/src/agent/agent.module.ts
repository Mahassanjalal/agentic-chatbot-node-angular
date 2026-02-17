import { Module } from '@nestjs/common';
import { AgentService } from './agent.service';
import { HealthcareOrchestratorService } from './healthcare-orchestrator.service';
import { HealthcareGraphService } from './graph/healthcare-graph';
import { RagModule } from '../rag/rag.module';
import { MemoryModule } from '../memory/memory.module';
import { LoggingModule } from '../logging/logging.module';
import { AppointmentsModule } from '../appointments/appointments.module';
import { TicketsModule } from '../tickets/tickets.module';
import { HandoffModule } from '../handoff/handoff.module';
import { KnowledgeBaseModule } from '../knowledge-base/knowledge-base.module';
import { SafetyModule } from '../safety/safety.module';
import { TriageModule } from '../triage/triage.module';
import { ConsentModule } from '../consent/consent.module';
import { FollowUpModule } from '../follow-up/follow-up.module';

@Module({
  imports: [
    RagModule,
    MemoryModule,
    LoggingModule,
    AppointmentsModule,
    TicketsModule,
    HandoffModule,
    KnowledgeBaseModule,
    SafetyModule,
    TriageModule,
    ConsentModule,
    FollowUpModule,
  ],
  providers: [
    AgentService,
    HealthcareOrchestratorService,
    HealthcareGraphService,
  ],
  exports: [
    AgentService,
    HealthcareOrchestratorService,
    HealthcareGraphService,
  ],
})
export class AgentModule {}
