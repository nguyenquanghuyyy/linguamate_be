import { Module } from '@nestjs/common';
import { PronunciationModule } from '../pronunciation/pronunciation.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [PronunciationModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
