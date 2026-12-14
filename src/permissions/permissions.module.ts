import { Module } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { HttpModule } from '@nestjs/axios';
import { PrismaModule } from 'src/prisma/prisma.module';
import { PermissionsController } from './permissions.controller';
import { PermissionsService } from './permissions.service';

@Module({
  imports: [HttpModule],
  controllers: [PermissionsController],
  providers: [PermissionsService, PrismaService]
})
export class PermissionsModule {}
