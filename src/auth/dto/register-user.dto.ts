import { IsEmail, IsNotEmpty, MinLength, ValidateIf } from 'class-validator';

export class RegisterUserDto {
    @IsNotEmpty({ message: 'Username is required' })
    username: string;

    @MinLength(8, { message: 'Password must be at least 8 characters' })
    password: string;

    @ValidateIf((dto) => dto.email !== undefined && dto.email !== null && dto.email !== '')
    @IsEmail({}, { message: 'Invalid email' })
    email?: string;
}
