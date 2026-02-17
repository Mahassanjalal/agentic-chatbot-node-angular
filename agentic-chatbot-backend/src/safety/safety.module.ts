import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SafetyService } from './safety.service';
import { SafetyAlert } from './entities/safety-alert.entity';

@Module({
  imports: [TypeOrmModule.forFeature([SafetyAlert])],
  providers: [SafetyService],
  exports: [SafetyService],
})
export class SafetyModule {}
