import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsISO8601, IsIn, IsInt, IsOptional, Matches } from 'class-validator';
import { invalidParameter } from '../../common/pagination/pagination-query.dto';
import { PtsStateEnum } from '../../database/enums/pts-state.enum';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function optionalText({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() || undefined : value;
}

function optionalNumber({ value }: { value: unknown }): unknown {
  if (typeof value !== 'string') {
    return value;
  }

  const normalized = value.trim();
  return normalized ? Number(normalized) : undefined;
}

export class ResearchFiltersQueryDto {
  @ApiPropertyOptional({
    description:
      'Data inicial (AAAA-MM-DD), inclusiva; filtra pela criação do PTS.',
    example: '2026-01-01',
  })
  @Transform(optionalText)
  @IsOptional()
  @Matches(DATE_ONLY, invalidParameter('startDate'))
  @IsISO8601({ strict: true }, invalidParameter('startDate'))
  startDate?: string;

  @ApiPropertyOptional({
    description:
      'Data final (AAAA-MM-DD), inclusiva; filtra pela criação do PTS.',
    example: '2026-12-31',
  })
  @Transform(optionalText)
  @IsOptional()
  @Matches(DATE_ONLY, invalidParameter('endDate'))
  @IsISO8601({ strict: true }, invalidParameter('endDate'))
  endDate?: string;

  @ApiPropertyOptional({
    description: 'Nível de suporte registrado no PTS (1 a 3).',
    enum: [1, 2, 3],
  })
  @Transform(optionalNumber)
  @IsOptional()
  @IsInt(invalidParameter('supportLevel'))
  @IsIn([1, 2, 3], invalidParameter('supportLevel'))
  supportLevel?: number;

  @ApiPropertyOptional({
    description: 'Status do PTS.',
    enum: PtsStateEnum,
  })
  @Transform(optionalText)
  @IsOptional()
  @IsIn(Object.values(PtsStateEnum), invalidParameter('ptsStatus'))
  ptsStatus?: PtsStateEnum;
}

export class ResearchExportQueryDto extends ResearchFiltersQueryDto {
  @ApiPropertyOptional({
    description: 'Formato do arquivo anonimizado.',
    enum: ['json', 'csv'],
    default: 'json',
  })
  @Transform(({ value }) => {
    const normalized = optionalText({ value });
    return normalized ?? 'json';
  })
  @IsOptional()
  @IsIn(['json', 'csv'], invalidParameter('format'))
  format: 'json' | 'csv' = 'json';
}

export type ResearchFilters = Pick<
  ResearchFiltersQueryDto,
  'startDate' | 'endDate' | 'supportLevel' | 'ptsStatus'
>;
