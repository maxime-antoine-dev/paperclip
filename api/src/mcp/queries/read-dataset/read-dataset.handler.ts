import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DatasetReader, describeTable, readTable } from '../../dataset-reader.service';
import { ReadDatasetQuery } from './read-dataset.query';

@QueryHandler(ReadDatasetQuery)
export class ReadDatasetHandler implements IQueryHandler<ReadDatasetQuery, string> {
  constructor(private readonly datasets: DatasetReader) {}

  async execute({ user, sourceId, projectId }: ReadDatasetQuery): Promise<string> {
    const { source, data, format } = await this.datasets.read(user, sourceId, projectId);
    return `“${source.title}” (${source.fileName}):\n${describeTable(readTable(new Uint8Array(data), format))}`;
  }
}
