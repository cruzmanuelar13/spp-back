import { Module } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { ClientsController } from './clients.controller';
import { ClientsService } from './clients.service';

@Module({
  imports: [],
  controllers: [ClientsController],
  providers: [ClientsService, PrismaService]
})
export class ClientsModule {}
