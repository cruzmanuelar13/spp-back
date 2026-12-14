// sales/dto/update-sale-status.dto.ts
import { IsEnum } from 'class-validator';
import { SaleStatus } from '@prisma/client';

export class UpdateSaleStatusDto {
  @IsEnum(SaleStatus, { message: 'Estado inválido' })
  status!: SaleStatus;
}