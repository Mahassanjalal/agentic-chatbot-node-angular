import { Module, forwardRef } from '@nestjs/common';
import { AgentService } from './agent.service';
import { AgentOrchestratorService } from './agent-orchestrator.service';
import { RagModule } from '../rag/rag.module';
import { MemoryModule } from '../memory/memory.module';
import { LoggingModule } from '../logging/logging.module';
import { AppointmentsModule } from '../appointments/appointments.module';
import { TicketsModule } from '../tickets/tickets.module';
import { HandoffModule } from '../handoff/handoff.module';
import { KnowledgeBaseModule } from '../knowledge-base/knowledge-base.module';

@Module({
  imports: [
    RagModule,
    MemoryModule,
    LoggingModule,
    AppointmentsModule,
    TicketsModule,
    HandoffModule,
    KnowledgeBaseModule,
  ],
  providers: [AgentService, AgentOrchestratorService],
  exports: [AgentService, AgentOrchestratorService],
})
export class AgentModule {}
