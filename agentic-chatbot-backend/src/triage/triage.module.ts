import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TriageService } from './triage.service';
import { SymptomAssessment } from './entities/symptom-assessment.entity';

@Module({
  imports: [TypeOrmModule.forFeature([SymptomAssessment])],
  providers: [TriageService],
  exports: [TriageService],
})
export class TriageModule {}
