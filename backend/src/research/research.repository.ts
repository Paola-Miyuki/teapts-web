import type { ResearchFilters } from './dto/research-filters-query.dto';

export type ResearchRecord = {
  patientId: string;
  birthDate: string | null;
  ptsId: string | null;
  ptsStatus: string | null;
  supportLevel: number | null;
  ptsCreatedAt: Date | string | null;
  goalsCount: number | string;
  goalsByType: Record<string, number | string>;
  goalsByStatus: Record<string, number | string>;
};

export abstract class ResearchRepository {
  abstract findRecords(filters: ResearchFilters): Promise<ResearchRecord[]>;
}
