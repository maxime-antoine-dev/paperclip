import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { REPORT_LIMITS, REPORT_REASONS, type ReportReason } from '@paperclip/core/moderation';
import { Button, Field, Logo } from '../components/ui.tsx';
import { reportPage } from '../server/admin.ts';
import { errorText } from '../server/client.ts';
import { t } from '../lib/i18n.ts';
import { useSession } from '../lib/session.tsx';

/** Anyone reading a published page can report it to the operator (lot 7). No sign-in needed. */
export function ReportPage() {
  const { id = '' } = useParams();
  const { me } = useSession();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const page = `${location.origin}/a/${id}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!reason) { setError(t('Choose what is wrong with the page.')); return; }
    if (reason === 'other' && !details.trim()) { setError(t('Say what is wrong in the details.')); return; }
    setBusy(true);
    setError('');
    try {
      await reportPage({ page: id, reason, details: details.trim() || undefined, email: email.trim() || undefined });
      setSent(true);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <div className="auth__card">
        <Link to="/" className="auth__brand"><Logo size={36} /><span>paperclip</span></Link>
        {sent ? (
          <div className="form">
            <h1>{t('Thank you')}</h1>
            <p>{t('The operator of this server was told, and will look at the page. They may remove it.')}</p>
            <a className="btn" href={page}>{t('Back to the page')}</a>
          </div>
        ) : (
          <form className="form" onSubmit={submit} noValidate>
            <h1>{t('Report a page')}</h1>
            <p className="muted">{t('Tell the operator of this server what is wrong with this page:')} <a href={page}>{page}</a></p>
            <fieldset className="choices">
              <legend>{t('What is wrong')}</legend>
              {REPORT_REASONS.map((r) => (
                <label key={r.id} className="choice">
                  <input type="radio" name="reason" checked={reason === r.id} onChange={() => setReason(r.id)} />
                  <span><strong>{t(r.label)}</strong><span className="muted">{t(r.help)}</span></span>
                </label>
              ))}
            </fieldset>
            <Field label={t('Details')} htmlFor="r-details" hint={t('Where on the page, and why. Links help.')}>
              <textarea id="r-details" rows={4} maxLength={REPORT_LIMITS.details} value={details} onChange={(e) => setDetails(e.target.value)} />
            </Field>
            <Field label={t('Your email (optional)')} htmlFor="r-email" hint={me ? t('Your account’s address is used if you leave it empty.') : t('So the operator can answer you.')}>
              <input id="r-email" type="email" autoComplete="email" maxLength={REPORT_LIMITS.email} value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            {error && <p className="form-error" role="alert">{error}</p>}
            <Button type="submit" variant="primary" disabled={busy}>{t('Send the report')}</Button>
          </form>
        )}
      </div>
    </main>
  );
}
