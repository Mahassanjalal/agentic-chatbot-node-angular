import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LoggingService } from './logging.service';
import { AgentLog } from './entities/agent-log.entity';

@Module({
  imports: [TypeOrmModule.forFeature([AgentLog])],
  providers: [LoggingService],
  exports: [LoggingService],
})
export class LoggingModule {}
