import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import type { AccountContext } from '../accounts/services/accounts.service';
import { CurrentAccount } from '../auth/decorators/current-account.decorator';
import { AdminGuard } from '../auth/guards/admin.guard';
import { AuthGuard } from '../auth/guards/auth.guard';
import {
  ErrorResponseDto,
  UnauthorizedResponseDto,
} from '../common/swagger/error-response.dto';
import { ResearchExportRecordDto } from './dto/research-export-record.dto';
import {
  ResearchExportQueryDto,
  ResearchFiltersQueryDto,
} from './dto/research-filters-query.dto';
import { ResearchMetricsResponseDto } from './dto/research-metrics-response.dto';
import { ResearchService } from './research.service';

function toCsv(records: ResearchExportRecordDto[]) {
  const rows = [
    ['anonymous_id', 'age_group', 'support_level', 'pts_status', 'goals_count'],
    ...records.map((record) => [
      record.anonymousId,
      record.ageGroup,
      record.supportLevel === null ? '' : String(record.supportLevel),
      record.ptsStatus,
      String(record.goalsCount),
    ]),
  ];

  return rows.map((row) => row.join(',')).join('\r\n');
}

@ApiTags('research')
@ApiCookieAuth()
@ApiBearerAuth()
@Controller('admin/research')
@UseGuards(AuthGuard, AdminGuard)
export class ResearchController {
  constructor(private readonly researchService: ResearchService) {}

  @Get('metrics')
  @ApiOperation({
    summary: 'Consulta indicadores agregados e anonimizados para pesquisa',
    description:
      'Filtra pela data de criação do PTS. Não retorna identificadores nem textos clínicos.',
  })
  @ApiOkResponse({ type: ResearchMetricsResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiUnauthorizedResponse({ type: UnauthorizedResponseDto })
  @ApiForbiddenResponse({ type: ErrorResponseDto })
  getMetrics(@Query() query: ResearchFiltersQueryDto) {
    return this.researchService.getMetrics(query);
  }

  @Get('export')
  @ApiOperation({
    summary: 'Exporta dataset anonimizado para pesquisa',
    description:
      'Retorna somente identificador sequencial sem vínculo, faixa etária, nível de suporte, status do PTS e quantidade de metas.',
  })
  @ApiProduces('application/json', 'text/csv')
  @ApiOkResponse({
    type: ResearchExportRecordDto,
    isArray: true,
    description: 'Dataset anonimizado em JSON ou CSV.',
  })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiUnauthorizedResponse({ type: UnauthorizedResponseDto })
  @ApiForbiddenResponse({ type: ErrorResponseDto })
  async exportDataset(
    @Query() query: ResearchExportQueryDto,
    @CurrentAccount() account: AccountContext,
    @Res({ passthrough: true }) response: Response,
  ) {
    const dataset = await this.researchService.exportDataset(
      query,
      account.accountId,
    );

    if (query.format === 'csv') {
      response.setHeader('Content-Type', 'text/csv; charset=utf-8');
      response.setHeader(
        'Content-Disposition',
        'attachment; filename="research-anonymized.csv"',
      );
      return toCsv(dataset);
    }

    response.setHeader(
      'Content-Disposition',
      'attachment; filename="research-anonymized.json"',
    );
    return dataset;
  }
}
