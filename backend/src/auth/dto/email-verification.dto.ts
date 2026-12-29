import {
    IsEmail,
    IsNotEmpty,
    IsOptional,
    IsString,
    Matches,
    MaxLength,
    MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';

export class RequestEmailVerificationDto {
    @IsEmail()
    @Transform(({ value }) =>
        typeof value === 'string'
            ? value.trim().toLowerCase()
            : value,
    )
    email!: string;
}

export class ConfirmEmailCodeDto {
    @IsString()
    @Transform(({ value }) => (typeof value === 'string' ? value.replace(/\s/g, '') : value))
    @Matches(/^\d{6}$/, { message: 'Enter the 6 digits from the email.' })
    code!: string;
}

export class ConfirmEmailVerificationDto {
    @IsString()
    @IsNotEmpty()
    @MinLength(20)
    @MaxLength(512)
    @Transform(({ value }) =>
        typeof value === 'string' ? value.trim() : value,
    )
    token!: string;

    @IsOptional()
    @IsEmail()
    @Transform(({ value }) =>
        typeof value === 'string' ? value.trim().toLowerCase() : value,
    )
    email?: string;
}
