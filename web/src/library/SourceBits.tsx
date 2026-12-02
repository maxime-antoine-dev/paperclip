// Small pieces that show a source the same way everywhere: the library, the capsule panel,
// the source picker and the import preview.

import { ExternalLink, FileText } from 'lucide-react';
import {
  DOCUMENT_TYPES, SOURCE_KIND_LABEL, citationMeta, sourceHref, sourceTitle,
  type SourceFields, type SourceFile, type SourceKindId,
} from '@paperclip/core/sources';
import { bytes } from '../lib/format.ts';
import { t } from '../lib/i18n.ts';

export function SourceKindTag({ kind, unsure }: { kind: SourceKindId; unsure?: boolean }) {
  return (
    <span className={`source-kind${unsure ? ' source-kind--unsure' : ''}`} title={unsure ? t('The kind is a guess: check it') : undefined}>
      {t(SOURCE_KIND_LABEL[kind] ?? 'Other')}{unsure ? ' ?' : ''}
    </span>
  );
}

type Citable = Pick<SourceFields, 'title' | 'url' | 'doi' | 'authors' | 'year' | 'publishedIn' | 'publisher' | 'pages'>;

/** Title and one line of citation. The title links to the DOI or the page when `link` is set. */
export function SourceLine({ s, link, locator }: { s: Citable; link?: boolean; locator?: string }) {
  const href = link ? sourceHref(s) : null;
  const meta = citationMeta(s);
  return (
    <span className="source-line">
      <span className="source-line__title">
        {href ? <a href={href} target="_blank" rel="noopener noreferrer">{sourceTitle(s)} <ExternalLink size={12} aria-label={t('(opens in a new tab)')} /></a> : sourceTitle(s)}
      </span>
      {(meta || locator) && <span className="source-line__meta">{[meta, locator].filter(Boolean).join(' · ')}</span>}
    </span>
  );
}

export const isImageFile = (f: SourceFile | null | undefined) => Boolean(f?.mime.startsWith('image/'));

/** A link to open or download a source's document. */
export function DocumentLink({ file, url }: { file: SourceFile; url: string }) {
  const type = DOCUMENT_TYPES[file.mime];
  return (
    <a className="doc-link" href={url} target="_blank" rel="noopener noreferrer" title={file.name}
      download={type?.inline ? undefined : file.name}>
      <FileText size={15} aria-hidden="true" />
      <span className="doc-link__name">{file.name}</span>
      <span className="doc-link__meta">{type ? t(type.label) : t('File')} · {bytes(file.size)}</span>
    </a>
  );
}
