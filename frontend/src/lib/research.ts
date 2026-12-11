import { ApiError, apiFetch, request } from '@/lib/api';

export type ResearchFilters = {
  startDate?: string;
  endDate?: string;
  supportLevel?: number;
  ptsStatus?: string;
};

export type ResearchMetrics = {
  totalPatients: number;
  patientsBySupportLevel: Record<string, number>;
  patientsByAgeGroup: Record<string, number>;
  totalPts: number;
  ptsByStatus: Record<string, number>;
  totalGoals: number;
  goalsByType: Record<string, number>;
  goalsByStatus: Record<string, number>;
  generatedAt: string;
};

export type ResearchExportRecord = {
  anonymousId: string;
  ageGroup: string;
  supportLevel: number | null;
  ptsStatus: string;
  goalsCount: number;
};

function toQuery(filters: ResearchFilters, format?: 'json' | 'csv') {
  const params = new URLSearchParams();

  for (const key of [
    'startDate',
    'endDate',
    'supportLevel',
    'ptsStatus',
  ] as const) {
    const value = filters[key];

    if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  }

  if (format) {
    params.set('format', format);
  }

  return params.toString();
}

export function getResearchMetrics(
  filters: ResearchFilters,
  signal?: AbortSignal,
) {
  const query = toQuery(filters);
  const path = `/admin/research/metrics${query ? `?${query}` : ''}`;

  return request<ResearchMetrics>(path, { signal });
}

export async function downloadResearchDataset(
  filters: ResearchFilters,
  format: 'json' | 'csv',
) {
  const query = toQuery(filters, format);
  const response = await apiFetch(`/admin/research/export?${query}`);

  if (!response.ok) {
    let body: Record<string, unknown> = {};

    try {
      body = (await response.json()) as Record<string, unknown>;
    } catch {
      // Errors without a JSON body still become an explicit API error below.
    }

    throw new ApiError(
      response.status,
      typeof body.status === 'string' ? body.status : undefined,
      typeof body.message === 'string' ? body.message : undefined,
    );
  }

  const blob = await response.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = `research-anonymized.${format}`;
  document.body.append(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(objectUrl);
}
