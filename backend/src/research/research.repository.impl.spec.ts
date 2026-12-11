import { jest } from '@jest/globals';
import type { Repository } from 'typeorm';
import { Patient } from '../patients/entities/patient.entity';
import { GoalStatus, GoalTerm } from '../pts/enums/goal.enums';
import { PtsStateEnum } from '../database/enums/pts-state.enum';
import { ResearchRepositoryImpl } from './research.repository.impl';

describe('ResearchRepositoryImpl', () => {
  it('selects only anonymous attributes and applies all provided filters', async () => {
    const rawRecord = {
      patientId: 'patient-internal-id',
      birthDate: '1990-05-20',
      ptsId: 'pts-internal-id',
      ptsStatus: PtsStateEnum.RUNNING,
      supportLevel: '2',
      ptsCreatedAt: new Date('2026-10-10T12:00:00.000Z'),
      goalsCount: '2',
      goalsByType_short: '1',
      goalsByType_medium: '1',
      goalsByType_long: '0',
      goalsByType_unknown: '0',
      goalsByStatus_in_progress: '1',
      goalsByStatus_achieved: '1',
      goalsByStatus_partially_achieved: '0',
      goalsByStatus_not_achieved: '0',
    };
    const queryBuilder = {
      innerJoin: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      setParameter: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      addGroupBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn<() => Promise<Record<string, unknown>[]>>(),
    };
    queryBuilder.getRawMany.mockResolvedValue([rawRecord]);
    const patientRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };
    const repository = new ResearchRepositoryImpl(
      patientRepository as unknown as Repository<Patient>,
    );

    const result = await repository.findRecords({
      startDate: '2026-10-01',
      endDate: '2026-10-31',
      supportLevel: 2,
      ptsStatus: PtsStateEnum.RUNNING,
    });

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'pts.createdAt >= :startDate',
      { startDate: '2026-10-01' },
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'pts.createdAt < :endDateExclusive',
      { endDateExclusive: '2026-11-01' },
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'pts.supportLevel = :supportLevel',
      { supportLevel: 2 },
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'pts.status = :ptsStatus',
      { ptsStatus: PtsStateEnum.RUNNING },
    );

    const selectedFields = [
      ...queryBuilder.select.mock.calls,
      ...queryBuilder.addSelect.mock.calls,
    ]
      .map(([expression]) => String(expression))
      .join(' ');
    expect(selectedFields).not.toMatch(
      /name|email|cpf|cns|address|clinical|socialSituation|diagnosisSummary|description/i,
    );
    expect(result[0]).toMatchObject({
      patientId: 'patient-internal-id',
      supportLevel: 2,
      goalsCount: '2',
      goalsByType: {
        [GoalTerm.Short]: '1',
        [GoalTerm.Medium]: '1',
        unknown: '0',
      },
      goalsByStatus: {
        [GoalStatus.InProgress]: '1',
        [GoalStatus.Achieved]: '1',
      },
    });
  });
});
