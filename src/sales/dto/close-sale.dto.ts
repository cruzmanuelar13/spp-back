import { Resultado } from '@prisma/client';
import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { MOTIVOS } from '../../agent/agent.utils';

export class CloseSaleDto {
  @IsEnum(Resultado, { message: 'El resultado debe ser ganado o perdido' })
  resultado!: Resultado;

  @IsOptional()
  @IsIn([...MOTIVOS], { message: 'Motivo de no conversión inválido' })
  motivo_perdido?: string;
}
