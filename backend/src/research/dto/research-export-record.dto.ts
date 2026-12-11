import { ApiProperty } from '@nestjs/swagger';

export class ResearchExportRecordDto {
  @ApiProperty({ example: 'REG-000001' })
  anonymousId!: string;

  @ApiProperty({ example: '30-44' })
  ageGroup!: string;

  @ApiProperty({ example: 2, nullable: true })
  supportLevel!: number | null;

  @ApiProperty({ example: 'running' })
  ptsStatus!: string;

  @ApiProperty({ example: 3 })
  goalsCount!: number;
}
