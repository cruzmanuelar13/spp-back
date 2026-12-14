import { IsEmail, IsInt, IsString, MinLength } from "class-validator";

export class RegisterDto {
  @IsString()
  @MinLength(2, { message: "El nombre debe tener al menos 2 caracteres" })
  name!: string;

  @IsEmail({}, { message: "El correo no es válido" })
  email!: string;

  @IsString()
  @MinLength(6, { message: "La contraseña debe tener al menos 6 caracteres" })
  password!: string;

  @IsInt({ message: "El role_id debe ser un número entero" })
  role_id?: number;
}