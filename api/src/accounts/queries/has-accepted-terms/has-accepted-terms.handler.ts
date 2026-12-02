import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { TermsService } from '../../terms.service';
import { HasAcceptedTermsQuery } from './has-accepted-terms.query';

@QueryHandler(HasAcceptedTermsQuery)
export class HasAcceptedTermsHandler implements IQueryHandler<HasAcceptedTermsQuery, boolean> {
  constructor(private readonly terms: TermsService) {}

  execute({ userId }: HasAcceptedTermsQuery): Promise<boolean> {
    return this.terms.hasAccepted(userId);
  }
}
