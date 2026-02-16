import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import configuration from './config/configuration';

// Feature modules
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { ChatModule } from './chat/chat.module';
import { AgentModule } from './agent/agent.module';
import { RagModule } from './rag/rag.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { TicketsModule } from './tickets/tickets.module';
import { MemoryModule } from './memory/memory.module';
import { LoggingModule } from './logging/logging.module';
import { HandoffModule } from './handoff/handoff.module';
import { KnowledgeBaseModule } from './knowledge-base/knowledge-base.module';

// Entities
import { User } from './users/entities/user.entity';
import { Conversation } from './chat/entities/conversation.entity';
import { Message } from './chat/entities/message.entity';
import { Appointment } from './appointments/entities/appointment.entity';
import { Ticket } from './tickets/entities/ticket.entity';
import { KnowledgeDocument } from './rag/entities/knowledge-document.entity';
import { Memory } from './memory/entities/memory.entity';
import { AgentLog } from './logging/entities/agent-log.entity';
import { HumanHandoff } from './handoff/entities/human-handoff.entity';

import { JwtAuthGuard } from './common/guards';

@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),

    // Database
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        const dbType = configService.get<string>('database.type') || 'sqlite';

        if (dbType === 'sqlite') {
          return {
            type: 'sqljs' as any,
            location: configService.get<string>('database.database') || './data/agentic-chatbot.sqlite',
            autoSave: true,
            entities: [User, Conversation, Message, Appointment, Ticket, KnowledgeDocument, Memory, AgentLog, HumanHandoff],
            synchronize: true, // Disable in production
            logging: configService.get<string>('nodeEnv') === 'development',
          };
        }

        return {
          type: 'postgres',
          host: configService.get<string>('database.host'),
          port: configService.get<number>('database.port'),
          username: configService.get<string>('database.username'),
          password: configService.get<string>('database.password'),
          database: configService.get<string>('database.database'),
          entities: [User, Conversation, Message, Appointment, Ticket, KnowledgeDocument, Memory, AgentLog, HumanHandoff],
          synchronize: true, // Disable in production
          logging: configService.get<string>('nodeEnv') === 'development',
        };
      },
      inject: [ConfigService],
    }),

    // Feature modules
    AuthModule,
    UsersModule,
    ChatModule,
    AgentModule,
    RagModule,
    AppointmentsModule,
    TicketsModule,
    MemoryModule,
    LoggingModule,
    HandoffModule,
    KnowledgeBaseModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
})
export class AppModule {}
