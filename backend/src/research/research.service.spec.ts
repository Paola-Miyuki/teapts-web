import { jest } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { GoalStatus, GoalTerm } from '../pts/enums/goal.enums';
import { PtsStateEnum } from '../database/enums/pts-state.enum';
import type { ResearchExportQueryDto } from './dto/research-filters-query.dto';
import type { ResearchRecord, ResearchRepository } from './research.repository';
import { ResearchService } from './research.service';

const records: ResearchRecord[] = [
  {
    patientId: 'patient-internal-1',
    birthDate: '1990-05-20',
    ptsId: 'pts-internal-1',
    ptsStatus: PtsStateEnum.RUNNING,
    supportLevel: 2,
    ptsCreatedAt: new Date('2026-10-01T10:00:00.000Z'),
    goalsCount: '2',
    goalsByType: { [GoalTerm.Short]: '1', [GoalTerm.Medium]: '1' },
    goalsByStatus: { [GoalStatus.InProgress]: '1', [GoalStatus.Achieved]: '1' },
  },
  {
    patientId: 'patient-internal-1',
    birthDate: '1990-05-20',
    ptsId: 'pts-internal-2',
    ptsStatus: PtsStateEnum.CONCLUDED,
    supportLevel: 3,
    ptsCreatedAt: new Date('2026-11-01T10:00:00.000Z'),
    goalsCount: '1',
    goalsByType: { [GoalTerm.Long]: '1' },
    goalsByStatus: { [GoalStatus.Achieved]: '1' },
  },
  {
    patientId: 'patient-internal-2',
    birthDate: null,
    ptsId: null,
    ptsStatus: null,
    supportLevel: null,
    ptsCreatedAt: null,
    goalsCount: 0,
    goalsByType: {},
    goalsByStatus: {},
  },
];

describe('ResearchService', () => {
  const researchRepository = {
    findRecords: jest.fn<ResearchRepository['findRecords']>(),
  };
  let service: ResearchService;

  beforeEach(() => {
    jest.clearAllMocks();
    researchRepository.findRecords.mockResolvedValue(records);
    service = new ResearchService(researchRepository);
  });

  it('aggregates unique patients, PTS and goal categories without returning PII', async () => {
    const result = await service.getMetrics({});

    expect(result).toMatchObject({
      totalPatients: 2,
      patientsBySupportLevel: { '3': 1, unknown: 1 },
      patientsByAgeGroup: { '30-44': 1, unknown: 1 },
      totalPts: 2,
      ptsByStatus: {
        [PtsStateEnum.RUNNING]: 1,
        [PtsStateEnum.CONCLUDED]: 1,
      },
      totalGoals: 3,
      goalsByType: {
        [GoalTerm.Short]: 1,
        [GoalTerm.Medium]: 1,
        [GoalTerm.Long]: 1,
      },
      goalsByStatus: {
        [GoalStatus.InProgress]: 1,
        [GoalStatus.Achieved]: 2,
      },
    });

    expect(JSON.stringify(result)).not.toContain('patient-internal');
    expect(JSON.stringify(result)).not.toMatch(
      /name|cpf|cns|email|address|clinicalHistory|socialSituation/i,
    );
  });

  it('exports only the approved anonymous fields with sequential IDs', async () => {
    const query: ResearchExportQueryDto = {
      format: 'json',
    };

    const result = await service.exportDataset(query, 'admin-internal-id');

    expect(result).toEqual([
      {
        anonymousId: 'REG-000001',
        ageGroup: '30-44',
        supportLevel: 3,
        ptsStatus: PtsStateEnum.CONCLUDED,
        goalsCount: 1,
      },
      {
        anonymousId: 'REG-000002',
        ageGroup: 'unknown',
        supportLevel: null,
        ptsStatus: 'no_pts',
        goalsCount: 0,
      },
    ]);
    expect(Object.keys(result[0]).sort()).toEqual(
      [
        'anonymousId',
        'ageGroup',
        'supportLevel',
        'ptsStatus',
        'goalsCount',
      ].sort(),
    );
    expect(JSON.stringify(result)).not.toContain('patient-internal');
  });

  it('rejects a date range whose start is after its end', async () => {
    await expect(
      service.getMetrics({
        startDate: '2026-12-02',
        endDate: '2026-12-01',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(researchRepository.findRecords).not.toHaveBeenCalled();
  });
});
