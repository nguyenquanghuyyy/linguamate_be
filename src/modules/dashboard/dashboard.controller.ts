import { Controller, Get, Query } from '@nestjs/common';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { DashboardService } from './dashboard.service';
import {
  DashboardProgressPeriod,
  QueryProgressDto,
} from './dto/query-progress.dto';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('overview')
  async getOverview(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboardService.getOverview(user.userId);
  }

  @Get('progress')
  async getProgress(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryProgressDto,
  ) {
    return this.dashboardService.getProgress(
      user.userId,
      query.period ?? DashboardProgressPeriod.DAY,
    );
  }
}
