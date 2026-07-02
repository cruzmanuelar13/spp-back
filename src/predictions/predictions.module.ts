import { Module } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { PredictionsController } from './predictions.controller';
import { PredictionsService } from './predictions.service';

@Module({
  imports: [],
  controllers: [PredictionsController],
  providers: [PredictionsService, PrismaService]
})
export class PredictionsModule {}
