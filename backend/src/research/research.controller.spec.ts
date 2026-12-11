import { jest } from '@jest/globals';
import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { AccountContext } from '../accounts/services/accounts.service';
import { AccountRole } from '../accounts/enums/account-role.enum';
import { createValidationPipe } from '../common/validation/create-validation-pipe';
import { AdminGuard } from '../auth/guards/admin.guard';
import { AuthGuard } from '../auth/guards/auth.guard';
import { ResearchController } from './research.controller';
import { ResearchService } from './research.service';

describe('ResearchController', () => {
  let app: INestApplication;
  let accountContext: AccountContext | null;
  const researchService = {
    getMetrics: jest.fn<ResearchService['getMetrics']>(),
    exportDataset: jest.fn<ResearchService['exportDataset']>(),
  };

  beforeEach(async () => {
    accountContext = {
      accountId: 'admin-1',
      role: AccountRole.Admin,
      patientProfileId: null,
      professionalProfileIds: [],
    };
    researchService.getMetrics.mockResolvedValue({
      totalPatients: 1,
      patientsBySupportLevel: { '2': 1 },
      patientsByAgeGroup: { '30-44': 1 },
      totalPts: 1,
      ptsByStatus: { running: 1 },
      totalGoals: 1,
      goalsByType: { short: 1 },
      goalsByStatus: { in_progress: 1 },
      generatedAt: '2026-11-04T16:30:00.000Z',
    });
    researchService.exportDataset.mockResolvedValue([
      {
        anonymousId: 'REG-000001',
        ageGroup: '30-44',
        supportLevel: 2,
        ptsStatus: 'running',
        goalsCount: 1,
      },
    ]);

    const moduleRef = await Test.createTestingModule({
      controllers: [ResearchController],
      providers: [
        AdminGuard,
        { provide: ResearchService, useValue: researchService },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          if (!accountContext) {
            throw new UnauthorizedException('Sessão não validada');
          }

          context
            .switchToHttp()
            .getRequest<{ accountContext?: AccountContext }>().accountContext =
            accountContext;
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.useLogger(false);
    app.useGlobalPipes(createValidationPipe());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('requires an authenticated session for metrics and export', async () => {
    accountContext = null;

    await request(app.getHttpServer())
      .get('/admin/research/metrics')
      .expect(401);
    await request(app.getHttpServer())
      .get('/admin/research/export')
      .expect(401);

    expect(researchService.getMetrics).not.toHaveBeenCalled();
    expect(researchService.exportDataset).not.toHaveBeenCalled();
  });

  it('restricts metrics and export to admins', async () => {
    accountContext = {
      accountId: 'user-1',
      role: AccountRole.User,
      patientProfileId: null,
      professionalProfileIds: [],
    };

    await request(app.getHttpServer())
      .get('/admin/research/metrics')
      .expect(403);
    await request(app.getHttpServer())
      .get('/admin/research/export')
      .expect(403);

    expect(researchService.getMetrics).not.toHaveBeenCalled();
    expect(researchService.exportDataset).not.toHaveBeenCalled();
  });

  it('returns metrics for an admin and validates the query filters', async () => {
    const response = await request(app.getHttpServer())
      .get('/admin/research/metrics')
      .query({
        startDate: '2026-10-01',
        endDate: '2026-10-31',
        supportLevel: '2',
        ptsStatus: 'running',
      })
      .expect(200);

    expect(response.body.totalPatients).toBe(1);
    expect(researchService.getMetrics).toHaveBeenCalledWith({
      startDate: '2026-10-01',
      endDate: '2026-10-31',
      supportLevel: 2,
      ptsStatus: 'running',
    });
  });

  it('streams the anonymized CSV export to an admin', async () => {
    const response = await request(app.getHttpServer())
      .get('/admin/research/export?format=csv')
      .expect(200);

    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.headers['content-disposition']).toContain(
      'research-anonymized.csv',
    );
    expect(response.text).toContain(
      'anonymous_id,age_group,support_level,pts_status,goals_count',
    );
    expect(response.text).toContain('REG-000001,30-44,2,running,1');
    expect(researchService.exportDataset).toHaveBeenCalledWith(
      expect.objectContaining({ format: 'csv' }),
      'admin-1',
    );
  });

  it('returns a downloadable JSON dataset by default', async () => {
    const response = await request(app.getHttpServer())
      .get('/admin/research/export')
      .expect(200);

    expect(response.headers['content-disposition']).toContain(
      'research-anonymized.json',
    );
    expect(response.body).toEqual([
      {
        anonymousId: 'REG-000001',
        ageGroup: '30-44',
        supportLevel: 2,
        ptsStatus: 'running',
        goalsCount: 1,
      },
    ]);
    expect(researchService.exportDataset).toHaveBeenCalledWith(
      expect.objectContaining({ format: 'json' }),
      'admin-1',
    );
  });

  it('rejects invalid filters', async () => {
    await request(app.getHttpServer())
      .get('/admin/research/metrics?supportLevel=4')
      .expect(400);

    expect(researchService.getMetrics).not.toHaveBeenCalled();
  });
});
