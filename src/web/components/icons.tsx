// The symbols of capsule kinds and statuses (from the original board). Interface icons come
// from lucide-react.

import type { KindId, StatusId } from '../../shared/model.ts';

const kindPaths: Record<KindId, string> = {
  event: '<path d="M4 14.5V2"/><path d="M4 2.6h8.2l-1.9 2.7L12.2 8H4"/>',
  quote: '<path d="M3.2 12.4c.1-3.3 1.1-5.5 3.1-7"/><path d="M9.2 12.4c.1-3.3 1.1-5.5 3.1-7"/><circle cx="4.6" cy="11.2" r="1.7" fill="currentColor" stroke="none"/><circle cx="10.6" cy="11.2" r="1.7" fill="currentColor" stroke="none"/>',
  picture: '<rect x="2" y="2.6" width="12" height="10.8" rx="1.6"/><path d="M2.6 12.2l3.6-4.1 2.6 2.6 1.9-1.9 2.8 3.1"/><circle cx="10.7" cy="5.7" r="1.1"/>',
  study: '<path d="M8 4.3C6.4 3.1 4.3 2.8 2 3.2v9.6c2.3-.4 4.4-.1 6 1.1z"/><path d="M8 4.3c1.6-1.2 3.7-1.5 6-1.1v9.6c-2.3-.4-4.4-.1-6 1.1"/>',
  external: '<path d="M2 13.8h12"/><path d="M2.6 11.2l3.2-3.7 2.7 2.1 4.6-5.3"/><path d="M10.2 4.1h3.2v3.2"/>',
  analysis: '<path d="M12.6 3H3.6l5 5-5 5h9"/>',
  figure: '<path d="M2 14h12"/><path d="M4.5 12.4V8.6" stroke-width="2.4"/><path d="M8 12.4V3.6" stroke-width="2.4"/><path d="M11.5 12.4V6.4" stroke-width="2.4"/>',
  text: '<path d="M3 3.8h10"/><path d="M3 6.9h10"/><path d="M3 10h10"/><path d="M3 13.1h6"/>',
  idea: '<path d="M6.2 12.3h3.6"/><path d="M6.7 14.5h2.6"/><path d="M8 1.8a4.2 4.2 0 0 0-2.6 7.5c.5.4.8 1 .8 1.6v.3h3.6v-.3c0-.6.3-1.2.8-1.6A4.2 4.2 0 0 0 8 1.8z"/>',
};

const statusPaths: Record<StatusId, string> = {
  new: '<circle cx="6" cy="6" r="4.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2.1 1.8"/>',
  todo: '<circle cx="6" cy="6" r="4.4" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  progress: '<circle cx="6" cy="6" r="4.4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M6 1.6a4.4 4.4 0 0 1 0 8.8z" fill="currentColor"/>',
  ready: '<circle cx="6" cy="6" r="4.8" fill="currentColor"/>',
  written: '<path d="M2.3 6.4l2.4 2.4 5-5.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
};

// Constant markup defined above, never user data.
export function KindIcon({ kind }: { kind: KindId }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" dangerouslySetInnerHTML={{ __html: kindPaths[kind] ?? kindPaths.idea }} />
  );
}

export function StatusIcon({ status }: { status: StatusId }) {
  return <svg viewBox="0 0 12 12" aria-hidden="true" dangerouslySetInnerHTML={{ __html: statusPaths[status] ?? statusPaths.new }} />;
}
