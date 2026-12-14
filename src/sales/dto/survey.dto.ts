import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class SurveyDto {
  @IsInt()
  @Min(1, { message: 'El puntaje mínimo es 1' })
  @Max(5, { message: 'El puntaje máximo es 5' })
  score!: number;

  @IsOptional()
  @IsString()
  @MaxLength(191)
  comment?: string;
}
