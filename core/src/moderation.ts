// What a reader can report about a published page (lot 7), shared by the report form in the
// web app and the API that checks it.

export const REPORT_REASONS = [
  { id: 'illegal', label: 'Illegal content', help: 'Something against the law where you live.' },
  { id: 'harassment', label: 'Harassment or hate', help: 'It attacks or threatens a person or a group.' },
  { id: 'privacy', label: 'Private information', help: 'It reveals someone’s personal details without their consent.' },
  { id: 'copyright', label: 'Copyright', help: 'It copies your work, or someone else’s, without permission.' },
  { id: 'spam', label: 'Spam or fraud', help: 'Advertising, scams or links to harmful sites.' },
  { id: 'other', label: 'Something else', help: 'Say what in the details.' },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]['id'];
export const isReportReason = (v: unknown): v is ReportReason => REPORT_REASONS.some((r) => r.id === v);

export const REPORT_LIMITS = {
  /** Characters of a report's details. */
  details: 2_000,
  /** Characters of the reporter's address. */
  email: 254,
} as const;
