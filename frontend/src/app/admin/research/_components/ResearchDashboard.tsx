'use client';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { ApiError } from '@/lib/api';
import {
  downloadResearchDataset,
  getResearchMetrics,
  type ResearchFilters,
  type ResearchMetrics,
} from '@/lib/research';
import styles from '../research.module.css';

const PTS_STATUS_LABELS: Record<string, string> = {
  draft: 'Rascunho',
  planning: 'Planejamento',
  running: 'Em andamento',
  concluded: 'Concluído',
  cancelled: 'Cancelado',
  rejected: 'Rejeitado',
};

const GOAL_STATUS_LABELS: Record<string, string> = {
  in_progress: 'Em andamento',
  achieved: 'Alcançada',
  partially_achieved: 'Parcialmente alcançada',
  not_achieved: 'Não alcançada',
};

const SUPPORT_LABELS: Record<string, string> = {
  '1': 'Nível 1',
  '2': 'Nível 2',
  '3': 'Nível 3',
  unknown: 'Não informado',
};

const AGE_LABELS: Record<string, string> = {
  '0-17': '0 a 17 anos',
  '18-29': '18 a 29 anos',
  '30-44': '30 a 44 anos',
  '45-59': '45 a 59 anos',
  '60+': '60 anos ou mais',
  unknown: 'Não informado',
};

const GOAL_TERM_LABELS: Record<string, string> = {
  short: 'Curto prazo',
  medium: 'Médio prazo',
  long: 'Longo prazo',
  unknown: 'Não informado',
};

function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    return (
      error.apiMessage ?? 'Não foi possível carregar os dados de pesquisa.'
    );
  }

  return 'Não foi possível carregar os dados de pesquisa.';
}

function Chart({
  title,
  data,
  labels,
}: {
  title: string;
  data: Record<string, number>;
  labels: Record<string, string>;
}) {
  const entries = Object.entries(data);
  const largest = Math.max(...entries.map(([, count]) => count), 0);

  return (
    <section className={styles.chart} aria-label={title}>
      <h2>{title}</h2>
      {entries.length === 0 ? (
        <p className={styles.noData}>Sem dados para os filtros selecionados.</p>
      ) : (
        <ul className={styles.chartList}>
          {entries.map(([key, count]) => (
            <li className={styles.chartRow} key={key}>
              <span className={styles.chartLabel}>{labels[key] ?? key}</span>
              <span
                className={styles.barTrack}
                role="img"
                aria-label={`${labels[key] ?? key}: ${count}`}
              >
                <span
                  className={styles.bar}
                  style={{
                    width: largest ? `${(count / largest) * 100}%` : '0%',
                  }}
                />
              </span>
              <strong className={styles.chartCount}>{count}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function filtersFromForm(form: HTMLFormElement): ResearchFilters {
  const formData = new FormData(form);
  const startDate = String(formData.get('startDate') ?? '');
  const endDate = String(formData.get('endDate') ?? '');
  const supportLevel = String(formData.get('supportLevel') ?? '');
  const ptsStatus = String(formData.get('ptsStatus') ?? '');

  return {
    ...(startDate ? { startDate } : {}),
    ...(endDate ? { endDate } : {}),
    ...(supportLevel ? { supportLevel: Number(supportLevel) } : {}),
    ...(ptsStatus ? { ptsStatus } : {}),
  };
}

export default function ResearchDashboard() {
  const [filters, setFilters] = useState<ResearchFilters>({});
  const [metrics, setMetrics] = useState<ResearchMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<'json' | 'csv' | null>(null);
  const [error, setError] = useState('');
  const [exportError, setExportError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    getResearchMetrics(filters, controller.signal)
      .then((result) => {
        setMetrics(result);
        setError('');
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(errorMessage(cause));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [filters]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    setFilters(filtersFromForm(event.currentTarget));
  }

  function clearFilters() {
    setLoading(true);
    setError('');
    setFilters({});
    setExportError('');
    document.querySelector<HTMLFormElement>('#research-filters')?.reset();
  }

  async function exportData(format: 'json' | 'csv') {
    setExporting(format);
    setExportError('');

    try {
      await downloadResearchDataset(filters, format);
    } catch (cause) {
      setExportError(errorMessage(cause));
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className={styles.dashboard}>
      <header className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>PPSUS · pesquisa</p>
          <h1>Dados anonimizados</h1>
          <p>
            Indicadores agregados de pacientes, PTS e metas para apoiar
            pesquisas.
          </p>
        </div>
        <p className={styles.privacyNotice}>
          Dados agregados e anonimizados. A exportação não inclui
          identificadores pessoais nem textos clínicos.
        </p>
      </header>

      <form
        id="research-filters"
        className={styles.filters}
        onSubmit={applyFilters}
      >
        <label className={styles.field}>
          <span>Data inicial</span>
          <input type="date" name="startDate" />
        </label>
        <label className={styles.field}>
          <span>Data final</span>
          <input type="date" name="endDate" />
        </label>
        <label className={styles.field}>
          <span>Nível de suporte</span>
          <select name="supportLevel" defaultValue="">
            <option value="">Todos</option>
            <option value="1">Nível 1</option>
            <option value="2">Nível 2</option>
            <option value="3">Nível 3</option>
          </select>
        </label>
        <label className={styles.field}>
          <span>Status do PTS</span>
          <select name="ptsStatus" defaultValue="">
            <option value="">Todos</option>
            {Object.entries(PTS_STATUS_LABELS).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className={styles.filterActions}>
          <button type="submit" className={styles.primaryButton}>
            Filtrar
          </button>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={clearFilters}
          >
            Limpar
          </button>
        </div>
      </form>

      <section className={styles.exportSection} aria-label="Exportar dados">
        <div>
          <h2>Exportar dataset</h2>
          <p>Os filtros aplicados também serão usados no arquivo.</p>
        </div>
        <div className={styles.exportActions}>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={loading || exporting !== null}
            onClick={() => void exportData('json')}
          >
            {exporting === 'json' ? 'Exportando JSON…' : 'Exportar JSON'}
          </button>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={loading || exporting !== null}
            onClick={() => void exportData('csv')}
          >
            {exporting === 'csv' ? 'Exportando CSV…' : 'Exportar CSV'}
          </button>
        </div>
      </section>

      {exportError && (
        <p className={styles.error} role="alert">
          {exportError}
        </p>
      )}

      {loading && (
        <p className={styles.loading} role="status">
          Carregando indicadores…
        </p>
      )}

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {metrics && !error && !loading && (
        <>
          <section className={styles.kpis} aria-label="Indicadores principais">
            <article className={styles.kpi}>
              <span>Total de pacientes</span>
              <strong>{metrics.totalPatients}</strong>
            </article>
            <article className={styles.kpi}>
              <span>Total de PTS</span>
              <strong>{metrics.totalPts}</strong>
            </article>
            <article className={styles.kpi}>
              <span>Total de metas</span>
              <strong>{metrics.totalGoals}</strong>
            </article>
          </section>

          <div className={styles.charts}>
            <Chart
              title="Pacientes por nível de suporte"
              data={metrics.patientsBySupportLevel}
              labels={SUPPORT_LABELS}
            />
            <Chart
              title="PTS por status"
              data={metrics.ptsByStatus}
              labels={PTS_STATUS_LABELS}
            />
            <Chart
              title="Metas por status"
              data={metrics.goalsByStatus}
              labels={GOAL_STATUS_LABELS}
            />
            <Chart
              title="Metas por prazo"
              data={metrics.goalsByType}
              labels={GOAL_TERM_LABELS}
            />
            <Chart
              title="Pacientes por faixa etária"
              data={metrics.patientsByAgeGroup}
              labels={AGE_LABELS}
            />
          </div>

          <p className={styles.generatedAt}>
            Indicadores gerados em{' '}
            {new Date(metrics.generatedAt).toLocaleString('pt-BR')}
          </p>
        </>
      )}
    </div>
  );
}
