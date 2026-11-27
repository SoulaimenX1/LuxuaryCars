import {
    IsBoolean,
    IsOptional,
    IsString,
    MaxLength,
    MinLength,
} from 'class-validator';

export class StartMaintenanceDto {
    @IsString()
    @MinLength(3)
    @MaxLength(200)
    reason!: string;

    @IsOptional()
    @IsString()
    @MaxLength(1000)
    notes?: string;
}

export class FinishMaintenanceDto {
    @IsBoolean()
    repairsConfirmed!: boolean;

    @IsBoolean()
    safetyChecksConfirmed!: boolean;

    @IsOptional()
    @IsString()
    @MaxLength(1000)
    completionNotes?: string;
}
