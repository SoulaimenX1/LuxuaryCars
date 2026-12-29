import { IsInt, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

// Only shapes and sizes are checked here. A missing value stays allowed so
// that the services keep answering with their own messages.

export class PreAuthTokenDto {
    @IsOptional() @IsString() @MaxLength(4096)
    preAuthToken?: string;
}

export class VerifyRecoveryDto extends PreAuthTokenDto {
    @IsOptional() @IsString() @MaxLength(256)
    code!: string;
}

export class VerifyPasskeyMfaDto extends PreAuthTokenDto {
    @IsOptional() @IsObject()
    response: any;
}

export class StepUpRecoveryDto {
    @IsOptional() @IsString() @MaxLength(256)
    code!: string;
}

export class StepUpPasskeyDto {
    @IsOptional() @IsObject()
    response: any;
}

export class RegenerateRecoveryCodesDto {
    @IsOptional() @IsObject()
    passkeyResponse?: any;
}

export class IssueEnrollmentDto {
    @IsOptional() @IsString() @MaxLength(64)
    targetUserId!: string;

    @IsOptional() @IsString() @MaxLength(1000)
    verificationNote?: string;

    @IsOptional() @IsInt()
    ttlMinutes?: number;
}

export class VerifyEnrollmentDto extends PreAuthTokenDto {
    @IsOptional() @IsString() @MaxLength(512)
    token!: string;
}
