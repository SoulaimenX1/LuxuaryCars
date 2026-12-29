import { IsInt, IsNumber, IsObject, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class HandoverDto {
    @IsOptional() @IsString() @MaxLength(2000)
    notes?: string;

    @IsOptional() @IsString() @MaxLength(2000)
    conditionNotes?: string;

    @IsOptional() @IsInt() @Min(0) @Max(5_000_000)
    mileageKm?: number;

    @IsOptional() @IsNumber() @Min(0) @Max(100)
    fuelLevelPct?: number;
}

export class ReturnRefundDto {
    @IsNumber() @Min(0)
    refundAmount!: number;

    @IsNumber() @Min(0)
    retainedAmount!: number;

    @IsOptional() @IsString() @MaxLength(2000)
    reason?: string;

    @IsOptional() @IsString() @MaxLength(5000)
    evidenceNotes?: string;

    @IsOptional() @IsNumber() @Min(0)
    excessDamageAmount?: number;

    @IsOptional() @IsObject()
    inspectionDetails?: Record<string, any>;
}
