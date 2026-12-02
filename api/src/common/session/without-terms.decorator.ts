import { SetMetadata } from '@nestjs/common';

export const WITHOUT_TERMS = 'paperclip:without-terms';

/**
 * A route a signed-in person may use before accepting the server's terms (lot 12): reading
 * who they are and the terms, accepting them, exporting their data, and the pages anyone
 * may open. Every other route answers 403 `TERMS_NOT_ACCEPTED` until they accept
 * (accounts' `TermsGuard`).
 */
export const WithoutTerms = () => SetMetadata(WITHOUT_TERMS, true);
