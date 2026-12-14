import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { AgentController } from './agent.controller';
import { AgentService } from './agent.service';
import { IndicatorsService } from './indicators.service';

@Module({
  imports: [HttpModule],
  controllers: [AgentController],
  providers: [AgentService, IndicatorsService, PrismaService],
  exports: [AgentService],
})
export class AgentModule { }
