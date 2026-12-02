import { Global, Module } from '@nestjs/common';
import { LiveEventsHandler } from './live-events.handler';
import { LiveEventsService } from './live-events.service';

@Global()
@Module({ providers: [LiveEventsService, LiveEventsHandler], exports: [LiveEventsService] })
export class LiveEventsModule {}
