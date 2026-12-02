import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Crown, Link2, Mail, Share2, X } from 'lucide-react';
import { client, unwrap, errorText, type Schemas } from '../server/client.ts';
import { keys } from '../server/query-client.ts';
import { ago } from '../lib/format.ts';
import { Avatar, Button, Dialog, IconButton, Spinner, useToast } from '../components/ui.tsx';

type Shared = 'editor' | 'viewer';
type Sharing = Schemas['SharingDto'] & { inviteLink?: string | null };

/** Who has access: people invited by email, and anyone holding the link (if it is on). */
export function ShareDialog({ open, onClose, projectId, title }: { open: boolean; onClose: () => void; projectId: string; title: string }) {
  const toast = useToast();
  const queries = useQueryClient();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Shared>('editor');
  const [manualLink, setManualLink] = useState<string | null>(null);
  const project = { params: { path: { id: projectId } } };

  const sharing = useQuery({
    queryKey: keys.sharing(projectId),
    queryFn: () => unwrap(client.GET('/api/projects/{id}/sharing', project)),
    enabled: open,
  });

  // Every change answers with the whole sharing state: it replaces the cached one.
  const change = useMutation({
    mutationFn: ({ run }: { run: () => Promise<Sharing>; done?: string }) => run(),
    onSuccess: (r, { done }) => {
      queries.setQueryData(keys.sharing(projectId), r);
      if (r.inviteLink) setManualLink(r.inviteLink);
      if (done) toast(done);
    },
  });

  useEffect(() => {
    if (!open) return;
    setManualLink(null);
    change.reset();
  }, [open, projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  // `run` is called later, by the mutation: read event values before, never inside it.
  const act = (run: () => Promise<Sharing>, done?: string) => change.mutate({ run, done });
  const member = (userId: string) => ({ params: { path: { id: projectId, userId } } });
  const invitation = (inviteId: string) => ({ params: { path: { id: projectId, inviteId } } });
  const data = sharing.data;
  const busy = change.isPending;
  const error = change.error ? errorText(change.error) : sharing.error ? errorText(sharing.error) : '';

  // Ownership transfer (lot 5): the dialog is the owner's, so it closes once you are not.
  async function makeOwner(m: { userId: string; name: string; email: string }) {
    const who = m.name || m.email;
    if (!confirm(`Make ${who} the owner of “${title}”? You become an editor: only ${who} can then delete the project, manage sharing or publish it. Its published piece goes with it.`)) return;
    try {
      await unwrap(client.POST('/api/projects/{id}/transfer', { ...project, body: { userId: m.userId } }));
      queries.removeQueries({ queryKey: keys.sharing(projectId) });
      void queries.invalidateQueries({ queryKey: keys.projects });
      toast(`${who} owns this project now.`);
      onClose();
    } catch (e) {
      toast(errorText(e));
    }
  }

  function invite(e: FormEvent) {
    e.preventDefault();
    const to = email.trim();
    act(async () => {
      const r = await unwrap(client.POST('/api/projects/{id}/invites', { ...project, body: { email: to, role } }));
      setEmail('');
      return r;
    }, `Invitation sent to ${to}.`);
  }

  const linkUrl = data?.link ? `${location.origin}/s/${data.link.token}` : '';
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toast('Link copied.'); } catch { toast('Copy failed: select the link and copy it.'); }
  };
  const nativeShare = typeof navigator.share === 'function';

  return (
    <Dialog open={open} onClose={onClose} title={`Share “${title}”`} wide>
      {!data && !error && <div className="center"><Spinner /></div>}
      {error && <p className="callout callout--danger" role="alert">{error}</p>}
      {data && (
        <>
          <section className="share-section">
            <h3><Mail size={16} /> Invite by email</h3>
            <form className="share-invite" onSubmit={invite}>
              <label className="visually-hidden" htmlFor="sh-email">Email address</label>
              <input id="sh-email" className="input grow" type="email" required placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              <label className="visually-hidden" htmlFor="sh-role">Access</label>
              <select id="sh-role" className="input share-role" value={role} onChange={(e) => setRole(e.target.value as Shared)}>
                <option value="editor">Can edit</option>
                <option value="viewer">Can view</option>
              </select>
              <Button type="submit" variant="primary" disabled={busy || !email.trim()}>Send invite</Button>
            </form>
            {manualLink && (
              <div className="callout callout--warning">
                <div className="grow">
                  <p>This server has no email delivery set up. Send this invitation link yourself:</p>
                  <div className="row"><input className="input grow mono" readOnly value={manualLink} onFocus={(e) => e.target.select()} /><Button onClick={() => copy(manualLink)}><Copy size={15} /> Copy</Button></div>
                </div>
              </div>
            )}
          </section>

          <section className="share-section">
            <h3>People with access</h3>
            <ul className="people">
              {data.members.map((m) => (
                <li key={m.userId}>
                  <Avatar name={m.name} email={m.email} size={32} />
                  <span className="people__who"><strong>{m.name || m.email}</strong><span className="muted">{m.email}{m.viaLink ? ' · joined through the link' : ''}</span></span>
                  {m.role === 'owner' ? <span className="muted">Owner</span> : (
                    <>
                      <select className="input share-role" aria-label={`Access for ${m.email}`} value={m.role} disabled={busy}
                        onChange={(e) => { const to = e.target.value as Shared; act(() => unwrap(client.PATCH('/api/projects/{id}/members/{userId}', { ...member(m.userId), body: { role: to } }))); }}>
                        <option value="editor">Can edit</option>
                        <option value="viewer">Can view</option>
                      </select>
                      <IconButton label={`Make ${m.name || m.email} the owner`} disabled={busy} onClick={() => void makeOwner(m)}>
                        <Crown size={16} />
                      </IconButton>
                      <IconButton label={`Remove ${m.email}`} disabled={busy}
                        onClick={() => act(() => unwrap(client.DELETE('/api/projects/{id}/members/{userId}', member(m.userId))), `${m.email} no longer has access.`)}>
                        <X size={16} />
                      </IconButton>
                    </>
                  )}
                </li>
              ))}
              {data.invites.map((i) => (
                <li key={i.id}>
                  <Avatar name="" email={i.email} size={32} />
                  <span className="people__who"><strong>{i.email}</strong><span className="muted">Invited {ago(i.createdAt)} · {i.role === 'editor' ? 'can edit' : 'can view'}</span></span>
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(() => unwrap(client.POST('/api/projects/{id}/invites/{inviteId}/resend', invitation(i.id))), 'Invitation sent again.')}>Resend</Button>
                  <IconButton label={`Cancel the invitation to ${i.email}`} disabled={busy}
                    onClick={() => act(() => unwrap(client.DELETE('/api/projects/{id}/invites/{inviteId}', invitation(i.id))), 'Invitation cancelled.')}>
                    <X size={16} />
                  </IconButton>
                </li>
              ))}
            </ul>
          </section>

          <section className="share-section">
            <h3><Link2 size={16} /> Link</h3>
            <label className="switch">
              <input type="checkbox" checked={Boolean(data.link)} disabled={busy}
                onChange={(e) => {
                  const on = e.target.checked;
                  act(() => unwrap(client.PUT('/api/projects/{id}/link', { ...project, body: { role: on ? 'viewer' : null } })), on ? 'Link sharing is on.' : 'Link sharing is off.');
                }} />
              <span>Anyone with the link {data.link ? '' : '(off)'}</span>
              {data.link && (
                <select className="input share-role" aria-label="What the link allows" value={data.link.role} disabled={busy}
                  onChange={(e) => { const to = e.target.value as Shared; act(() => unwrap(client.PUT('/api/projects/{id}/link', { ...project, body: { role: to } }))); }}>
                  <option value="viewer">can view</option>
                  <option value="editor">can edit</option>
                </select>
              )}
            </label>
            {data.link && (
              <>
                <div className="row">
                  <input className="input grow mono" readOnly value={linkUrl} aria-label="Share link" onFocus={(e) => e.target.select()} />
                  <Button onClick={() => copy(linkUrl)}><Copy size={15} /> Copy</Button>
                  {nativeShare && <Button onClick={() => navigator.share({ title, url: linkUrl }).catch(() => {})}><Share2 size={15} /> Share</Button>}
                </div>
                <p className="muted share-note">
                  {data.link.role === 'editor'
                    ? 'People with the link can view without an account, and edit once signed in.'
                    : 'People with the link can view, without an account.'}
                  {' '}Turning the link off removes everyone who joined through it.
                </p>
              </>
            )}
          </section>
        </>
      )}
    </Dialog>
  );
}
