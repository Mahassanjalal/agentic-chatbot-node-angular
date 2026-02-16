import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HandoffService } from './handoff.service';
import { HandoffController } from './handoff.controller';
import { HumanHandoff } from './entities/human-handoff.entity';

@Module({
  imports: [TypeOrmModule.forFeature([HumanHandoff])],
  controllers: [HandoffController],
  providers: [HandoffService],
  exports: [HandoffService],
})
export class HandoffModule {}
