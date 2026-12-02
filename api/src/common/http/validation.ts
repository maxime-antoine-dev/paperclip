import { type ArgumentMetadata, Injectable, type PipeTransform, ValidationPipe, type ValidationError } from '@nestjs/common';
import { ApiError } from '../api-error';

/** The first message class-validator produced, depth first, so a 400 says one clear thing. */
function firstMessage(errors: ValidationError[]): string {
  for (const e of errors) {
    const own = e.constraints ? Object.values(e.constraints)[0] : undefined;
    if (own) return own;
    const nested = e.children?.length ? firstMessage(e.children) : '';
    if (nested) return nested;
  }
  return 'The request is not valid.';
}

/** DTOs are validated and turned into their class. Their messages are the sentences people see. */
export function validationPipe() {
  return new ValidationPipe({
    transform: true,
    // Several bodies are checked by core's own validators (ops, sources, imports), so a DTO
    // may document a shape without a decorator on every field.
    forbidUnknownValues: false,
    exceptionFactory: (errors) => new ApiError('INVALID_REQUEST', firstMessage(errors)),
  });
}

/** A JSON body must be an object, not a list or a bare value. */
@Injectable()
export class JsonObjectBodyPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    if (metadata.type !== 'body' || metadata.data) return value;
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new ApiError('INVALID_REQUEST', 'The request body must be a JSON object.');
    }
    return value;
  }
}
