// sales/dto/create-sale.dto.ts
import {
  IsInt,
  IsString,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsArray,
  ArrayMinSize,
  ValidateNested,
  IsOptional,
  IsIn,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SaleStatus, PaymentMethod } from '@prisma/client';
import { CreateSaleItemDto } from './create-sale-item.dto';
import { CANALES, TEMPORADAS } from '../../agent/agent.utils';

export class CreateSaleDto {
  @IsInt()
  user_id!: number;

  @IsOptional()
  @IsInt()
  client_id?: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  client_name?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  client_phone?: string;

  @IsDateString()
  sale_date!: string;

  @IsString()
  @IsNotEmpty()
  address_delivery!: string;

  @IsEnum(PaymentMethod, { message: 'Método de pago inválido' })
  payment_method!: PaymentMethod;

  @IsOptional()
  @IsEnum(SaleStatus, { message: 'Estado inválido' })
  status?: SaleStatus;

  @IsOptional()
  @IsIn([...CANALES], { message: 'Canal inválido' })
  canal?: string;

  @IsOptional()
  @IsIn([...TEMPORADAS], { message: 'Temporada inválida' })
  temporada?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'El pedido debe tener al menos un producto' })
  @ValidateNested({ each: true })
  @Type(() => CreateSaleItemDto)
  items!: CreateSaleItemDto[];
}