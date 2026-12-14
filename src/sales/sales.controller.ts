import { BadRequestException, Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { SalesService } from './sales.service';
import { CreateSaleDto } from './dto/create-sale.dto';
import { UpdateSaleStatusDto } from './dto/update-sale-status.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '@nestjs/passport';
import { CloseSaleDto } from './dto/close-sale.dto';
import { SurveyDto } from './dto/survey.dto';

@Controller('sales')
export class SalesController {
  constructor(private salesService: SalesService) { }

  @Get()
  async all(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('riesgo') riesgo?: string,
    @Query('resultado') resultado?: string,
  ) {
    const pageNumber = page ? parseInt(page, 10) : 1;
    const limitNumber = limit ? parseInt(limit, 10) : 10;
    return this.salesService.all(pageNumber, limitNumber, riesgo, resultado);
  }

  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    return this.salesService.findOne(id);
  }

  @Post()
  async create(@Body() dto: CreateSaleDto) {
    return this.salesService.create(dto);
  }

  @Get(':id/motivo-sugerido')
  async motivoSugerido(@Param('id', ParseIntPipe) id: number) {
    return this.salesService.motivoSugerido(id);
  }

  @Post(':id/evaluar')
  async evaluar(@Param('id', ParseIntPipe) id: number) {
    return this.salesService.evaluar(id);
  }

  @Patch(':id/cerrar')
  async cerrar(@Param('id', ParseIntPipe) id: number, @Body() dto: CloseSaleDto) {
    return this.salesService.cerrar(id, dto);
  }

  @Post(':id/encuesta')
  async encuesta(@Param('id', ParseIntPipe) id: number, @Body() dto: SurveyDto) {
    return this.salesService.registrarEncuesta(id, dto);
  }

  @Patch(':id/status')
  async updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSaleStatusDto,
  ) {
    return this.salesService.updateStatus(id, dto);
  }

  @UseGuards(AuthGuard('jwt'))
  @Post('import')
  @UseInterceptors(FileInterceptor('file'))
  async importExcel(@UploadedFile() file: Express.Multer.File, @Req() req: any) {
    if (!file) {
      throw new BadRequestException('No se recibió ningún archivo');
    }

    const userId = req.user.id;
    const fileType =
      file.originalname.toLowerCase().endsWith('.xlsx') ||
        file.originalname.toLowerCase().endsWith('.xls')
        ? 'Excel'
        : 'Archivo';

    return this.salesService.importFromExcel(
      file.buffer,
      userId,
      file.originalname,
      fileType,
      file.size,
    );
  }

  @Get('import/history')
  async getImportHistory(@Query('page') page?: string, @Query('limit') limit?: string) {
    const pageNumber = page ? parseInt(page, 10) : 1;
    const limitNumber = limit ? parseInt(limit, 10) : 10;
    return this.salesService.getImportHistory(pageNumber, limitNumber);
  }
}
