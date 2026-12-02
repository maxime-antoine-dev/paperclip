import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { CONFIG, type Config } from '../../../config/config';
import { ListAppsQuery } from './list-apps.query';

export type ConnectedApp = { clientId: string; name: string; uri: string | null; connectedAt: string; lastUsedAt: string | null };
/** The apps, and the address to give a new one (null when MCP is off on this server). */
export type ConnectedApps = { mcpUrl: string | null; apps: ConnectedApp[] };

type Row = { client_id: string; name: string | null; uri: string | null; connected_at: string | number; last_used_at: string | number | null };

/** Better Auth stores dates as numbers or ISO text depending on the column; both read here. */
const iso = (v: string | number | null): string | null => (v == null ? null : new Date(v).toISOString());

@QueryHandler(ListAppsQuery)
export class ListAppsHandler implements IQueryHandler<ListAppsQuery, ConnectedApps> {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  async execute({ userId }: ListAppsQuery): Promise<ConnectedApps> {
    if (!this.config.mcpUrl) return { mcpUrl: null, apps: [] };
    const rows = await this.dataSource.query<Row[]>(
      `select k.clientId as client_id, c.name, c.uri, min(k.createdAt) as connected_at,
              (select max(t.createdAt) from oauthRefreshToken t where t.userId = k.userId and t.clientId = k.clientId) as last_used_at
       from oauthConsent k join oauthClient c on c.clientId = k.clientId
       where k.userId = ? group by k.clientId order by connected_at desc`,
      [userId],
    );
    return {
      mcpUrl: this.config.mcpUrl,
      apps: rows.map((r) => ({
        clientId: r.client_id, name: r.name || 'AI app', uri: r.uri, connectedAt: iso(r.connected_at) ?? '', lastUsedAt: iso(r.last_used_at),
      })),
    };
  }
}
