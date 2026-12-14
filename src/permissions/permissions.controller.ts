import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { AdminGuard } from 'src/auth/admin.guard';
import { PermissionsService } from './permissions.service';

// Gestión de usuarios, roles y permisos: solo el administrador
@UseGuards(AdminGuard)
@Controller('permissions')
export class PermissionsController {
  constructor(private permissionsService: PermissionsService) { }

  @Get()
  async all(@Query('page') page?: string, @Query('limit') limit?: string) {
    const pageNumber = page ? parseInt(page, 10) : 1;
    const limitNumber = limit ? parseInt(limit, 10) : 10;
    return this.permissionsService.all(pageNumber, limitNumber);
  }
}
