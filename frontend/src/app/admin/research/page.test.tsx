import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRouter } from 'next/navigation';

import type { Account } from '@/lib/account';
import { personalData } from '@/test-utils/account';
import { useAccount } from '@/hooks/useAccount';
import ResearchPage from './page';

jest.mock('@/hooks/useAccount', () => ({
  useAccount: jest.fn(),
}));

jest.mock('next/navigation', () => ({
  useRouter: jest.fn(),
}));

const ADMIN: Account = {
  accountId: 'admin-id',
  name: 'Admin',
  email: 'admin@example.com',
  role: 'admin',
  ...personalData,
  patientProfileId: null,
  professionalProfileIds: [],
};

const METRICS = {
  totalPatients: 12,
  patientsBySupportLevel: { '1': 2, '2': 7, '3': 3 },
  patientsByAgeGroup: { '18-29': 5, '30-44': 7 },
  totalPts: 9,
  ptsByStatus: { running: 6, concluded: 3 },
  totalGoals: 25,
  goalsByType: { short: 12, medium: 8, long: 5 },
  goalsByStatus: { in_progress: 10, achieved: 15 },
  generatedAt: '2026-11-04T16:30:00.000Z',
};

const metricUrls: string[] = [];
const exportUrls: string[] = [];

function jsonResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: jest.fn().mockResolvedValue(body),
  } as unknown as Response;
}

function exportResponse(): Response {
  return {
    ok: true,
    status: 200,
    blob: jest.fn().mockResolvedValue(new Blob(['anonymous dataset'])),
  } as unknown as Response;
}

describe('ResearchPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    metricUrls.length = 0;
    exportUrls.length = 0;
    (useAccount as jest.Mock).mockReturnValue({
      account: ADMIN,
      error: null,
      retry: jest.fn(),
      updateAccount: jest.fn(),
    });
    (useRouter as jest.Mock).mockReturnValue({
      push: jest.fn(),
      replace: jest.fn(),
      refresh: jest.fn(),
    });
    global.fetch = jest.fn((input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes('/admin/research/metrics')) {
        metricUrls.push(url);
        return Promise.resolve(jsonResponse(METRICS));
      }

      if (url.includes('/admin/research/export')) {
        exportUrls.push(url);
        return Promise.resolve(exportResponse());
      }

      throw new Error(`Unexpected request: ${url}`);
    });
    Object.defineProperty(window.URL, 'createObjectURL', {
      configurable: true,
      value: jest.fn().mockReturnValue('blob:research'),
    });
    Object.defineProperty(window.URL, 'revokeObjectURL', {
      configurable: true,
      value: jest.fn(),
    });
  });

  it('renders KPI totals and anonymous data charts', async () => {
    render(<ResearchPage />);

    expect(await screen.findByText('Dados anonimizados')).toBeInTheDocument();
    await screen.findByText('Total de pacientes');
    expect(
      within(screen.getByText('Total de pacientes').parentElement!).getByText(
        '12',
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByText('Total de metas').parentElement!).getByText('25'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: 'PTS por status' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/não inclui identificadores pessoais/i),
    ).toBeInTheDocument();
  });

  it('applies date, support and PTS status filters to the metrics request', async () => {
    const user = userEvent.setup();
    render(<ResearchPage />);
    await screen.findByText('Total de pacientes');

    fireEvent.change(screen.getByLabelText('Data inicial'), {
      target: { value: '2026-10-01' },
    });
    fireEvent.change(screen.getByLabelText('Data final'), {
      target: { value: '2026-10-31' },
    });
    await user.selectOptions(screen.getByLabelText('Nível de suporte'), '2');
    await user.selectOptions(screen.getByLabelText('Status do PTS'), 'running');
    await user.click(screen.getByRole('button', { name: 'Filtrar' }));

    await waitFor(() => {
      expect(metricUrls.at(-1)).toContain('startDate=2026-10-01');
      expect(metricUrls.at(-1)).toContain('endDate=2026-10-31');
      expect(metricUrls.at(-1)).toContain('supportLevel=2');
      expect(metricUrls.at(-1)).toContain('ptsStatus=running');
    });
  });

  it.each(['json', 'csv'] as const)(
    'downloads the anonymized %s dataset using the active filters',
    async (format) => {
      const user = userEvent.setup();
      const downloads: string[] = [];
      jest
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(function (this: HTMLAnchorElement) {
          downloads.push(this.download);
        });

      render(<ResearchPage />);
      await screen.findByText('Total de pacientes');
      fireEvent.change(screen.getByLabelText('Data inicial'), {
        target: { value: '2026-10-01' },
      });
      await user.click(screen.getByRole('button', { name: 'Filtrar' }));
      await waitFor(() =>
        expect(metricUrls.at(-1)).toContain('startDate=2026-10-01'),
      );

      await user.click(
        screen.getByRole('button', {
          name: format === 'json' ? 'Exportar JSON' : 'Exportar CSV',
        }),
      );

      await waitFor(() => {
        expect(exportUrls).toHaveLength(1);
        expect(exportUrls[0]).toContain(`format=${format}`);
        expect(exportUrls[0]).toContain('startDate=2026-10-01');
        expect(downloads).toEqual([`research-anonymized.${format}`]);
      });
    },
  );
});
