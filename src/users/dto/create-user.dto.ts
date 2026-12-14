import { IsEmail, IsInt, IsString, MinLength } from 'class-validator';

export class CreateUserDto {
  @IsEmail({}, { message: 'Debe ser un email válido' })
  email!: string;

  @IsString()
  name!: string;

  @IsString()
  @MinLength(6, { message: 'La contraseña debe tener al menos 6 caracteres' })
  password!: string;

  @IsInt({ message: 'El role_id debe ser un número entero' })
  role_id!: number;
}