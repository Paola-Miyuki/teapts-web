import { ApiProperty } from '@nestjs/swagger';

export class ResearchMetricsResponseDto {
  @ApiProperty({ example: 120 })
  totalPatients!: number;

  @ApiProperty({
    description: 'Contagem de pacientes por nível registrado no PTS.',
    example: { '1': 40, '2': 50, '3': 20, unknown: 10 },
  })
  patientsBySupportLevel!: Record<string, number>;

  @ApiProperty({
    description: 'Contagem de pacientes por faixa etária, sem datas exatas.',
    example: {
      '0-17': 35,
      '18-29': 40,
      '30-44': 25,
      '45-59': 15,
      '60+': 3,
      unknown: 2,
    },
  })
  patientsByAgeGroup!: Record<string, number>;

  @ApiProperty({ example: 95 })
  totalPts!: number;

  @ApiProperty({
    description: 'Contagem de PTS por status.',
    example: { draft: 12, planning: 20, running: 35, concluded: 28 },
  })
  ptsByStatus!: Record<string, number>;

  @ApiProperty({ example: 240 })
  totalGoals!: number;

  @ApiProperty({
    description: 'Contagem de metas por prazo (curto, médio ou longo).',
    example: { short: 80, medium: 100, long: 50, unknown: 10 },
  })
  goalsByType!: Record<string, number>;

  @ApiProperty({
    description: 'Contagem de metas por status.',
    example: {
      in_progress: 100,
      achieved: 80,
      partially_achieved: 40,
      not_achieved: 20,
    },
  })
  goalsByStatus!: Record<string, number>;

  @ApiProperty({ example: '2026-11-04T16:30:00.000Z' })
  generatedAt!: string;
}
