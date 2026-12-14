import { IsArray, IsInt, IsString, } from 'class-validator';

export class CreateRoleDto {

  @IsString()
  name!: string;

  @IsString()
  description!: string;

  @IsArray()
  @IsInt({ each: true })
  permissions!: number[];
}