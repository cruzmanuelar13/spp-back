import { Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AgentService } from './agent.service';
import { IndicatorsService } from './indicators.service';
import { AdminGuard } from 'src/auth/admin.guard';

@UseGuards(AuthGuard('jwt'))
@Controller('agent')
export class AgentController {
  constructor(
    private agent: AgentService,
    private indicators: IndicatorsService,
  ) { }

  /** Estado del Agente y versión de los modelos en producción. */
  @Get('salud')
  salud() {
    return this.agent.salud();
  }

  /** Indicadores I1–I4 de la tesis calculados con los pedidos registrados. */
  @Get('indicadores')
  indicadores(@Query('desde') desde?: string, @Query('hasta') hasta?: string) {
    return this.indicators.indicadores(desde, hasta);
  }

  /** Pedidos abiertos con riesgo Alto/Medio de no convertirse (HU16). */
  @Get('alertas')
  alertas() {
    return this.indicators.alertas();
  }

  /** Historial de versiones de los modelos con sus métricas (HU15). */
  @Get('modelos')
  modelos() {
    return this.agent.modelos();
  }

  /** Reentrena solo con los pedidos cerrados nuevos (HU14). */
  @UseGuards(AdminGuard)
  @Post('reentrenar')
  reentrenar() {
    return this.indicators.reentrenar();
  }
}
