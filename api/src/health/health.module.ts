import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { CheckReadyHandler } from './queries/check-ready/check-ready.handler';

@Module({ controllers: [HealthController], providers: [CheckReadyHandler] })
export class HealthModule {}
