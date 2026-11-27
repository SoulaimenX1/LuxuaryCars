
import { ConfigService } from '@nestjs/config';

import {
    TypeOrmModuleOptions,
} from '@nestjs/typeorm';

export function createDatabaseConfig(
    config: ConfigService,
): TypeOrmModuleOptions {
    const sslEnabled = config.get<boolean>('DB_SSL') ?? false;
    const rejectUnauthorized =
        config.get<boolean>('DB_SSL_REJECT_UNAUTHORIZED') ?? true;
    const poolMax = config.get<number>('DB_POOL_MAX') ?? 20;
    const idleTimeoutMillis =
        config.get<number>('DB_POOL_IDLE_TIMEOUT_MS') ?? 30000;
    const connectionTimeoutMillis =
        config.get<number>('DB_POOL_CONNECTION_TIMEOUT_MS') ?? 5000;
    const statementTimeoutMs =
        config.get<number>('DB_STATEMENT_TIMEOUT_MS') ?? 15000;
    const idleInTxTimeoutMs =
        config.get<number>('DB_IDLE_IN_TRANSACTION_SESSION_TIMEOUT_MS') ?? 30000;

    return {
        // Database type
        type: 'postgres',

        // Database connection
        host: config.getOrThrow<string>(
            'DB_HOST',
        ),

        port: config.getOrThrow<number>(
            'DB_PORT',
        ),

        username: config.getOrThrow<string>(
            'DB_USERNAME',
        ),

        password: config.getOrThrow<string>(
            'DB_PASSWORD',
        ),

        database: config.getOrThrow<string>(
            'DB_DATABASE',
        ),

        // Load entities registered by NestJS modules
        autoLoadEntities: true,

        // Database changes are managed by migrations
        synchronize: false,

        // Do not execute migrations automatically
        migrationsRun: false,

        ssl: sslEnabled ? { rejectUnauthorized } : false,

        extra: {
            max: poolMax,
            idleTimeoutMillis,
            connectionTimeoutMillis,
            ...(statementTimeoutMs > 0
                ? { statement_timeout: statementTimeoutMs }
                : {}),
            ...(idleInTxTimeoutMs > 0
                ? { idle_in_transaction_session_timeout: idleInTxTimeoutMs }
                : {}),
        },

        // Database logging
        logging:
            config.get<string>('NODE_ENV') ===
                'development'
                ? ['error', 'warn']
                : ['error'],
    };
}
