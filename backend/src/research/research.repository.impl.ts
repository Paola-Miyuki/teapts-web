import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AccountStatus } from '../accounts/enums/account-status.enum';
import { Patient } from '../patients/entities/patient.entity';
import { GoalStatus, GoalTerm } from '../pts/enums/goal.enums';
import { PtsGoalEntity } from '../pts/entities/pts-goal.entity';
import { PtsEntity } from '../pts/entities/pts.entity';
import type { ResearchFilters } from './dto/research-filters-query.dto';
import { ResearchRepository, type ResearchRecord } from './research.repository';

function nextDate(date: string) {
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

@Injectable()
export class ResearchRepositoryImpl extends ResearchRepository {
  constructor(
    @InjectRepository(Patient)
    private readonly patientRepository: Repository<Patient>,
  ) {
    super();
  }

  async findRecords(filters: ResearchFilters): Promise<ResearchRecord[]> {
    const query = this.patientRepository
      .createQueryBuilder('patient')
      .innerJoin('patient.account', 'account')
      .leftJoin(
        PtsEntity,
        'pts',
        'pts.patientId = patient.accountId AND pts.deletedAt IS NULL',
      )
      .leftJoin(
        PtsGoalEntity,
        'goal',
        'goal.ptsId = pts.id AND goal.deletedAt IS NULL',
      )
      .where('account.status = :activeStatus', {
        activeStatus: AccountStatus.Active,
      })
      .select('patient.accountId', 'patientId')
      .addSelect('account.birthDate', 'birthDate')
      .addSelect('pts.id', 'ptsId')
      .addSelect('pts.status', 'ptsStatus')
      .addSelect('pts.supportLevel', 'supportLevel')
      .addSelect('pts.createdAt', 'ptsCreatedAt')
      .addSelect('COUNT(DISTINCT goal.id)', 'goalsCount');

    for (const term of Object.values(GoalTerm)) {
      query.addSelect(
        `COUNT(DISTINCT CASE WHEN goal.term = :term_${term} THEN goal.id END)`,
        `goalsByType_${term}`,
      );
      query.setParameter(`term_${term}`, term);
    }

    query.addSelect(
      'COUNT(DISTINCT CASE WHEN goal.term IS NULL THEN goal.id END)',
      'goalsByType_unknown',
    );

    for (const status of Object.values(GoalStatus)) {
      query.addSelect(
        `COUNT(DISTINCT CASE WHEN goal.status = :goal_status_${status} THEN goal.id END)`,
        `goalsByStatus_${status}`,
      );
      query.setParameter(`goal_status_${status}`, status);
    }

    if (filters.startDate) {
      query.andWhere('pts.createdAt >= :startDate', {
        startDate: filters.startDate,
      });
    }

    if (filters.endDate) {
      query.andWhere('pts.createdAt < :endDateExclusive', {
        endDateExclusive: nextDate(filters.endDate),
      });
    }

    if (filters.supportLevel !== undefined) {
      query.andWhere('pts.supportLevel = :supportLevel', {
        supportLevel: filters.supportLevel,
      });
    }

    if (filters.ptsStatus) {
      query.andWhere('pts.status = :ptsStatus', {
        ptsStatus: filters.ptsStatus,
      });
    }

    if (
      filters.startDate ||
      filters.endDate ||
      filters.supportLevel !== undefined ||
      filters.ptsStatus
    ) {
      query.andWhere('pts.id IS NOT NULL');
    }

    query
      .groupBy('patient.accountId')
      .addGroupBy('account.birthDate')
      .addGroupBy('pts.id')
      .addGroupBy('pts.status')
      .addGroupBy('pts.supportLevel')
      .addGroupBy('pts.createdAt');

    const rawRecords = await query.getRawMany<Record<string, unknown>>();

    return rawRecords.map((record) => ({
      patientId: String(record.patientId),
      birthDate: (record.birthDate as string | null) ?? null,
      ptsId: (record.ptsId as string | null) ?? null,
      ptsStatus: (record.ptsStatus as string | null) ?? null,
      supportLevel:
        record.supportLevel == null ? null : Number(record.supportLevel),
      ptsCreatedAt:
        (record.ptsCreatedAt as Date | string | null | undefined) ?? null,
      goalsCount: (record.goalsCount as number | string | undefined) ?? 0,
      goalsByType: Object.fromEntries([
        ...Object.values(GoalTerm).map((term) => [
          term,
          (record[`goalsByType_${term}`] as number | string | undefined) ?? 0,
        ]),
        [
          'unknown',
          (record.goalsByType_unknown as number | string | undefined) ?? 0,
        ],
      ]),
      goalsByStatus: Object.fromEntries(
        Object.values(GoalStatus).map((status) => [
          status,
          (record[`goalsByStatus_${status}`] as number | string | undefined) ??
            0,
        ]),
      ),
    }));
  }
}
