import { Module } from '@nestjs/common';
import { ReservationAutoArchiveService } from './reservation-auto-archive.service.js';

@Module({
    providers: [ReservationAutoArchiveService],
    exports: [ReservationAutoArchiveService],
})
export class ReservationArchiveModule {}
