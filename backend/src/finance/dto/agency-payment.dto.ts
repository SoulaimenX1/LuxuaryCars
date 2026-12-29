import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class RequestAgencyPaymentDto {
    @IsOptional() @IsString() @MaxLength(200)
    agencyName?: string;

    @IsOptional() @IsString() @MaxLength(1000)
    notes?: string;
}

export class ApproveAgencyPaymentDto {
    @IsOptional() @IsIn(['cash', 'card', 'bank_transfer'])
    method?: 'cash' | 'card' | 'bank_transfer';

    @IsOptional() @IsString() @MaxLength(1000)
    notes?: string;

    @IsOptional() @IsString() @MaxLength(100)
    recordedReference?: string;
}

export class RejectAgencyPaymentDto {
    // An empty reason is refused by the controller with its own message.
    @IsOptional() @IsString() @MaxLength(1000)
    reason?: string;
}
