import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { AdminGuard } from 'src/auth/admin.guard';
import { RolesService } from './roles.service';
import { CreateRoleDto } from './dto/create-role.dto';

// Gestión de usuarios, roles y permisos: solo el administrador
@UseGuards(AdminGuard)
@Controller('roles')
export class RolesController {
  constructor(private rolesService: RolesService) { }

  @Get()
  async all(@Query('page') page?: string, @Query('limit') limit?: string) {
    const pageNumber = page ? parseInt(page, 10) : 1;
    const limitNumber = limit ? parseInt(limit, 10) : 10;
    return this.rolesService.all(pageNumber, limitNumber);
  }

  
  @Post()
  async create(@Body() dto: CreateRoleDto) {
    return this.rolesService.create(dto);
  }
}