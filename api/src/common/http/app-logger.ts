import { ConsoleLogger, type LogLevel } from '@nestjs/common';

/** Nest's start-up chatter: a line per module and per route. */
const QUIET = new Set(['InstanceLoader', 'RoutesResolver', 'RouterExplorer', 'NestFactory', 'NestApplication']);

/**
 * The API's logger (lot 7): Nest's, without the start-up lines that say nothing an operator
 * needs, and with LOG_FORMAT=json one JSON object per line, for a log collector.
 */
export class AppLogger extends ConsoleLogger {
  constructor(levels: LogLevel[], json: boolean) {
    super('paperclip', { logLevels: levels, json, colors: !json && process.stdout.isTTY });
  }

  override log(message: unknown, ...rest: unknown[]): void {
    const context = rest[rest.length - 1];
    if (typeof context === 'string' && QUIET.has(context)) return;
    super.log(message, ...rest);
  }
}
