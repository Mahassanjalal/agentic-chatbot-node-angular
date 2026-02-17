import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConsentService } from './consent.service';
import { PatientConsent } from './entities/patient-consent.entity';

@Module({
  imports: [TypeOrmModule.forFeature([PatientConsent])],
  providers: [ConsentService],
  exports: [ConsentService],
})
export class ConsentModule {}
