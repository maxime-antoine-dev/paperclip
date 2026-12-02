import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { AiConnectionsService, type AiConnectionView } from '../../ai-connections.service';
import { AiConnectionEntity } from '../../entities/ai-connection.entity';
import { ListConnectionsQuery } from './list-connections.query';

export type AiSettings = { connections: AiConnectionView[]; ollama: boolean };

/** Your AI connections, oldest first, and whether this server offers Ollama. */
@QueryHandler(ListConnectionsQuery)
export class ListConnectionsHandler implements IQueryHandler<ListConnectionsQuery, AiSettings> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly connections: AiConnectionsService,
  ) {}

  async execute({ userId }: ListConnectionsQuery): Promise<AiSettings> {
    const rows = await this.dataSource.getRepository(AiConnectionEntity).find({ where: { userId }, order: { createdAt: 'ASC' } });
    return { connections: rows.map((r) => this.connections.view(r)), ollama: this.connections.ollamaOffered };
  }
}
