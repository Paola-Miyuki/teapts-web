import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ResearchMetricsResponseDto } from './dto/research-metrics-response.dto';
import type { ResearchExportRecordDto } from './dto/research-export-record.dto';
import type {
  ResearchExportQueryDto,
  ResearchFilters,
} from './dto/research-filters-query.dto';
import type { ResearchRecord } from './research.repository';
import { ResearchRepository } from './research.repository';

const AGE_GROUPS = ['0-17', '18-29', '30-44', '45-59', '60+', 'unknown'];

type PatientAggregate = {
  birthDate: string | null;
  pts: ResearchRecord[];
};

export function getAgeGroup(
  birthDate: string | null,
  referenceDate: Date,
): string {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
    return 'unknown';
  }

  const [year, month, day] = birthDate.split('-').map(Number);
  let age = referenceDate.getUTCFullYear() - year;
  const birthdayHasPassed =
    referenceDate.getUTCMonth() + 1 > month ||
    (referenceDate.getUTCMonth() + 1 === month &&
      referenceDate.getUTCDate() >= day);

  if (!birthdayHasPassed) {
    age -= 1;
  }

  if (age < 0) {
    return 'unknown';
  }
  if (age < 18) {
    return '0-17';
  }
  if (age < 30) {
    return '18-29';
  }
  if (age < 45) {
    return '30-44';
  }
  if (age < 60) {
    return '45-59';
  }
  return '60+';
}

function increment(counts: Record<string, number>, key: string, value = 1) {
  counts[key] = (counts[key] ?? 0) + value;
}

function byLatestPts(records: ResearchRecord[]) {
  const patients = new Map<string, PatientAggregate>();

  for (const record of records) {
    const current = patients.get(record.patientId) ?? {
      birthDate: record.birthDate,
      pts: [],
    };

    if (record.ptsId) {
      current.pts.push(record);
    }

    patients.set(record.patientId, current);
  }

  return patients;
}

function latestPts(records: ResearchRecord[]) {
  return [...records].sort((a, b) => {
    const dateA = a.ptsCreatedAt ? new Date(a.ptsCreatedAt).getTime() : 0;
    const dateB = b.ptsCreatedAt ? new Date(b.ptsCreatedAt).getTime() : 0;
    return dateB - dateA;
  })[0];
}

function assertDateRange(filters: ResearchFilters) {
  if (
    filters.startDate &&
    filters.endDate &&
    filters.startDate > filters.endDate
  ) {
    throw new BadRequestException({
      status: 'VALIDATION_ERROR',
      message: 'A data inicial deve ser anterior ou igual à data final.',
    });
  }
}

@Injectable()
export class ResearchService {
  private readonly logger = new Logger(ResearchService.name);

  constructor(private readonly researchRepository: ResearchRepository) {}

  async getMetrics(
    filters: ResearchFilters,
  ): Promise<ResearchMetricsResponseDto> {
    assertDateRange(filters);
    const generatedAt = new Date();
    const records = await this.researchRepository.findRecords(filters);
    const patients = byLatestPts(records);
    const metrics: ResearchMetricsResponseDto = {
      totalPatients: patients.size,
      patientsBySupportLevel: {},
      patientsByAgeGroup: Object.fromEntries(
        AGE_GROUPS.map((group) => [group, 0]),
      ),
      totalPts: 0,
      ptsByStatus: {},
      totalGoals: 0,
      goalsByType: {},
      goalsByStatus: {},
      generatedAt: generatedAt.toISOString(),
    };

    for (const patient of patients.values()) {
      const pts = latestPts(patient.pts);
      increment(
        metrics.patientsBySupportLevel,
        pts?.supportLevel == null ? 'unknown' : String(pts.supportLevel),
      );
      increment(
        metrics.patientsByAgeGroup,
        getAgeGroup(patient.birthDate, generatedAt),
      );
    }

    for (const record of records) {
      if (!record.ptsId) {
        continue;
      }

      metrics.totalPts += 1;
      metrics.totalGoals += Number(record.goalsCount);
      increment(metrics.ptsByStatus, record.ptsStatus ?? 'unknown');

      for (const [term, count] of Object.entries(record.goalsByType)) {
        increment(metrics.goalsByType, term, Number(count));
      }

      for (const [status, count] of Object.entries(record.goalsByStatus)) {
        increment(metrics.goalsByStatus, status, Number(count));
      }
    }

    return metrics;
  }

  async exportDataset(
    query: ResearchExportQueryDto,
    adminId: string,
  ): Promise<ResearchExportRecordDto[]> {
    const { format, ...filters } = query;
    assertDateRange(filters);
    const records = await this.researchRepository.findRecords(filters);
    const patients = byLatestPts(records);
    const referenceDate = new Date();
    const dataset = [...patients.values()]
      .map((patient) => {
        const pts = latestPts(patient.pts);
        return {
          ageGroup: getAgeGroup(patient.birthDate, referenceDate),
          supportLevel: pts?.supportLevel ?? null,
          ptsStatus: pts?.ptsStatus ?? 'no_pts',
          goalsCount: pts ? Number(pts.goalsCount) : 0,
        };
      })
      .map((record, index) => ({
        anonymousId: `REG-${String(index + 1).padStart(6, '0')}`,
        ...record,
      }));

    this.logger.log(
      JSON.stringify({
        event: 'research_dataset_exported',
        userId: adminId,
        generatedAt: new Date().toISOString(),
        filters,
        format,
        recordCount: dataset.length,
      }),
    );

    return dataset;
  }
}
