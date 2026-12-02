import { type CallHandler, type ExecutionContext, Inject, Injectable, type NestInterceptor, type Type, mixin } from '@nestjs/common';
import type { Request, Response } from 'express';
import multer from 'multer';
import type { Observable } from 'rxjs';
import { ApiError } from '../api-error';
import { CONFIG, type Config } from '../../config/config';

const mb = (bytes: number) => Math.round(bytes / 1048576);

/**
 * Reads a multipart form with one `file` field into memory, refusing it early when it is
 * over the limit: first by its announced length, before reading anything, then while
 * reading. `limit` picks the setting (images or documents) and `what` names them in the
 * message. Text fields of the form land in the body.
 */
export function FileUpload(limit: 'maxUploadBytes' | 'maxDocumentBytes', what: string): Type<NestInterceptor> {
  @Injectable()
  class FileUploadInterceptor implements NestInterceptor {
    private readonly max: number;
    private readonly upload: ReturnType<ReturnType<typeof multer>['single']>;

    constructor(@Inject(CONFIG) config: Config) {
      this.max = config[limit];
      this.upload = multer({
        storage: multer.memoryStorage(),
        limits: { fileSize: this.max, files: 1 },
        // Browsers send file names as UTF-8.
        defParamCharset: 'utf8',
      }).single('file');
    }

    async intercept(ctx: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
      const req = ctx.switchToHttp().getRequest<Request>();
      const res = ctx.switchToHttp().getResponse<Response>();
      const tooLarge = () => new ApiError('TOO_LARGE', `${what} are limited to ${mb(this.max)} MB.`);
      const announced = Number(req.headers['content-length']);
      // Room for the rest of the form: a few fields around the file.
      if (Number.isFinite(announced) && announced > this.max + 1_048_576) throw tooLarge();
      await new Promise<void>((resolve, reject) => {
        this.upload(req, res, (err: unknown) => {
          if (!err) return resolve();
          if ((err as { code?: string }).code === 'LIMIT_FILE_SIZE') reject(tooLarge());
          else reject(err instanceof Error ? err : new Error('The upload could not be read.'));
        });
      });
      return next.handle();
    }
  }
  return mixin(FileUploadInterceptor);
}

/** A file read by FileUpload. */
export type UploadedFileData = Express.Multer.File;
