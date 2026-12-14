import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { AdminGuard } from 'src/auth/admin.guard';
import { PredictionsService } from './predictions.service';

@Controller('predictions')
export class PredictionsController {
  constructor(private predictionsService: PredictionsService) { }

  /** Reentrena el modelo de demanda con las ventas reales y genera una proyección nueva. */
  @UseGuards(AdminGuard)
  @Post('train')
  async train() {
    return this.predictionsService.train();
  }

  /** Genera la proyección de demanda con el modelo en producción. */
  @Post('generate')
  async generate(@Body('days_ahead') daysAhead?: number) {
    return this.predictionsService.generate(Number(daysAhead) || 30);
  }

  @Get('latest')
  async getLatest(@Query('days') days?: string) {
    const daysAhead = days ? parseInt(days, 10) : 7;
    return this.predictionsService.getLatest(daysAhead);
  }
}
