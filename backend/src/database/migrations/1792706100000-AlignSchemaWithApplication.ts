import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { MigrationInterface, QueryRunner } from 'typeorm';

export class AlignSchemaWithApplication1792706100000 implements MigrationInterface {
    name = 'AlignSchemaWithApplication1792706100000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            readFileSync(
                join(process.cwd(), 'database', 'patches', '036-align-schema-with-application.sql'),
                'utf8',
            ),
        );
    }

    public async down(): Promise<void> {
        throw new Error('This migration repairs the schema and has no safe rollback.');
    }
}
