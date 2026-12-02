import { Module } from '@nestjs/common';
import { SearchCapsulesHandler } from './queries/search-capsules/search-capsules.handler';
import { SearchController } from './search.controller';

@Module({
  controllers: [SearchController],
  providers: [SearchCapsulesHandler],
})
export class SearchModule {}
