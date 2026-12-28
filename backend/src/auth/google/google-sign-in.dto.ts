import { IsString, Length } from 'class-validator';

export class GoogleSignInDto {
    @IsString()
    @Length(10, 2048)
    code!: string;

    @IsString()
    @Length(43, 128)
    codeVerifier!: string;

    @IsString()
    @Length(16, 128)
    nonce!: string;
}
