import { IsEnum, IsOptional } from 'class-validator';

export enum DashboardProgressPeriod {
  DAY = 'day',
  WEEK = 'week',
  MONTH = 'month',
}

export class QueryProgressDto {
  @IsOptional()
  @IsEnum(DashboardProgressPeriod, {
    message: 'Khoảng thời gian thống kê phải là day, week hoặc month.',
  })
  period?: DashboardProgressPeriod = DashboardProgressPeriod.DAY;
}
