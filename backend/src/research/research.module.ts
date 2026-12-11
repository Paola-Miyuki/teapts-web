import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountsModule } from '../accounts/accounts.module';
import { Patient } from '../patients/entities/patient.entity';
import { ResearchController } from './research.controller';
import { ResearchRepository } from './research.repository';
import { ResearchRepositoryImpl } from './research.repository.impl';
import { ResearchService } from './research.service';

@Module({
  imports: [AccountsModule, TypeOrmModule.forFeature([Patient])],
  controllers: [ResearchController],
  providers: [
    ResearchService,
    { provide: ResearchRepository, useClass: ResearchRepositoryImpl },
  ],
})
export class ResearchModule {}
