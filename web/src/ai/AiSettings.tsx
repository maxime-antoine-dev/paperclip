import { useState, type FormEvent } from 'react';
import { Copy, Plug, Unplug } from 'lucide-react';
import { AI_PROVIDERS, chatModels, type AiProviderId } from '@paperclip/core/ai';
import { Button, Field, onRadioKeys, Spinner, useToast } from '../components/ui.tsx';
import { ago, when } from '../lib/format.ts';
import { t } from '../lib/i18n.ts';
import { errorText } from '../server/client.ts';
import {
  addConnection, disconnectApp, removeConnection, updateConnection, useAiSettings, useConnectedApps, useModels, type AiConnection,
} from '../server/ai.ts';

/**
 * Settings › AI inside paperclip (lot 3): the AI providers you connected with your own key.
 * Keys go to the server, which checks them with the provider and keeps them sealed; they
 * never come back. Lot 29: optional, after AI apps, and folded while nothing is connected:
 * without a connection the AI buttons of the app stay hidden.
 */
export function AiConnectionsCard() {
  const settings = useAiSettings();
  const connections = settings.data?.connections ?? [];
  const [adding, setAdding] = useState(false);
  // Open when something is connected, or when a link asked for this card (/settings#ai).
  const [open, setOpen] = useState(() => location.hash === '#ai');
  const shown = open || connections.length > 0;
  return (
    <section className="card" id="ai">
      <h2>{t('AI inside paperclip')} <span className="tag">{t('optional')}</span></h2>
      <p className="muted">
        {t('With your own key (Claude, OpenAI, OpenRouter) or this server’s Ollama, an AI also works inside paperclip: a chat on each board that proposes changes, drafts and checks in Write mode, help with charts and sources. Without one, those buttons stay hidden. Your key is checked with the provider, kept encrypted on this server, and never shown again.')}
      </p>
      {settings.isPending && <Spinner />}
      {settings.isError && <p className="form-error">{errorText(settings.error)}</p>}
      {connections.length > 0 && (
        <ul className="ai-list">
          {connections.map((c) => <ConnectionRow key={c.id} c={c} many={connections.length > 1} />)}
        </ul>
      )}
      {settings.data && !shown && <div><Button onClick={() => setOpen(true)}><Plug size={16} /> {t('Connect an AI with a key')}</Button></div>}
      {settings.data && shown && (adding || !connections.length
        ? <AddConnection ollama={settings.data.ollama} onDone={() => { setAdding(false); setOpen(false); }} canCancel />
        : <div><Button onClick={() => setAdding(true)}><Plug size={16} /> {t('Connect another AI')}</Button></div>)}
    </section>
  );
}

function ConnectionRow({ c, many }: { c: AiConnection; many: boolean }) {
  const toast = useToast();
  const [mode, setMode] = useState<null | 'model' | 'key' | 'remove'>(null);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const models = useModels(c.provider === 'ollama' ? null : c.id, mode === 'model');

  async function run(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    setError('');
    try { await fn(); setMode(null); setKey(''); toast(done); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  return (
    <li className="ai-item">
      <div className="ai-item__head">
        <div>
          <strong>{t(c.label)}</strong> <span className="muted">· {c.model}</span>
          {c.isDefault && many && <span className="tag">{t('Default')}</span>}
          {!c.usable && <span className="tag tag--danger">{t('Not usable')}</span>}
          <div className="panel__meta">
            {c.keyHint ? `${t('Key …{hint}', { hint: c.keyHint })} · ` : ''}{t('Connected {when}', { when: when(c.createdAt) })}{c.lastUsedAt ? ` · ${t('last used {ago}', { ago: ago(c.lastUsedAt) })}` : ''}
          </div>
        </div>
        <div className="row">
          <Button size="sm" variant="ghost" onClick={() => setMode(mode === 'model' ? null : 'model')}>{t('Model')}</Button>
          {c.provider !== 'ollama' && <Button size="sm" variant="ghost" onClick={() => setMode(mode === 'key' ? null : 'key')}>{t('Key')}</Button>}
          {many && !c.isDefault && <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => updateConnection(c.id, { isDefault: true }), t('{name} is now your default AI.', { name: t(c.label) }))}>{t('Make default')}</Button>}
          <Button size="sm" variant="ghost" onClick={() => setMode(mode === 'remove' ? null : 'remove')}>{t('Remove')}</Button>
        </div>
      </div>
      {!c.usable && (
        <p className="callout callout--warning">
          {c.provider === 'ollama' ? t('This server no longer offers Ollama.') : t('Its key can no longer be read on this server (its secret changed). Give the key again.')}
        </p>
      )}
      {mode === 'model' && (
        models.isPending ? <Spinner label={t('Asking the provider for its models')} />
          : models.isError ? <p className="form-error">{errorText(models.error)}</p>
            : (
              <div className="row">
                <select className="input grow" aria-label={t('Model')} value={c.model} disabled={busy}
                  onChange={(e) => run(() => updateConnection(c.id, { model: e.target.value }), t('Now using {model}.', { model: e.target.value }))}>
                  {[...new Set([c.model, ...(models.data ?? [])])].map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
            )
      )}
      {mode === 'key' && (
        <form className="row" onSubmit={(e) => { e.preventDefault(); void run(() => updateConnection(c.id, { key: key.trim() }), t('Key replaced.')); }}>
          <input className="input grow" type="password" autoComplete="off" placeholder={t('The new key')} aria-label={t('New key')} value={key} onChange={(e) => setKey(e.target.value)} />
          <Button type="submit" disabled={busy || !key.trim()}>{t('Check and save')}</Button>
        </form>
      )}
      {mode === 'remove' && (
        <div className="row">
          <span>{t('Remove {name}? Your chats stay.', { name: t(c.label) })}</span>
          <Button size="sm" variant="danger" disabled={busy} onClick={() => run(() => removeConnection(c.id), t('{name} removed.', { name: t(c.label) }))}>{t('Remove')}</Button>
          <Button size="sm" onClick={() => setMode(null)}>{t('Cancel')}</Button>
        </div>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </li>
  );
}

function AddConnection({ ollama, onDone, canCancel }: { ollama: boolean; onDone: () => void; canCancel: boolean }) {
  const toast = useToast();
  const offered = AI_PROVIDERS.filter((p) => p.id !== 'ollama' || ollama);
  const [provider, setProvider] = useState<AiProviderId>(offered[0].id);
  const [key, setKey] = useState('');
  const [model, setModel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const info = AI_PROVIDERS.find((p) => p.id === provider)!;
  const ollamaModels = useModels(null, provider === 'ollama');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await addConnection({ provider, ...(info.needsKey ? { key: key.trim() } : {}), ...(model ? { model } : {}) });
      toast(t('{name} connected, using {model}.', { name: t(r.connection.label), model: r.connection.model }));
      setKey('');
      onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="seg" role="radiogroup" aria-label={t('Provider')} onKeyDown={onRadioKeys}>
        {offered.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={provider === p.id} tabIndex={provider === p.id ? 0 : -1}
            onClick={() => { setProvider(p.id); setError(''); setModel(''); }}>{t(p.label)}</button>
        ))}
      </div>
      {info.needsKey ? (
        <Field label={t('API key')} htmlFor="ai-key" hint={<>{t('Create one at')} <a href={info.keyUrl} target="_blank" rel="noreferrer">{new URL(info.keyUrl).host}</a>. {t('Using it is billed to your account there.')}</>}>
          <input id="ai-key" type="password" autoComplete="off" placeholder={info.keyPlaceholder} value={key} onChange={(e) => setKey(e.target.value)} />
        </Field>
      ) : (
        <Field label={t('Model')} htmlFor="ai-model" hint={t('Runs on this server: nothing leaves it.')}>
          {ollamaModels.isPending ? <Spinner /> : ollamaModels.isError ? <p className="form-error">{errorText(ollamaModels.error)}</p> : (
            <select id="ai-model" value={model} onChange={(e) => setModel(e.target.value)}>
              <option value="">{t('Suggested')}</option>
              {chatModels(ollamaModels.data ?? []).map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          )}
        </Field>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="row">
        <Button type="submit" variant="primary" disabled={busy || (info.needsKey && !key.trim())}>
          {busy ? <><Spinner label={t('Checking')} /> {t('Checking…')}</> : <><Plug size={16} /> {t('Connect')}</>}
        </Button>
        {canCancel && <Button onClick={onDone}>{t('Cancel')}</Button>}
      </div>
    </form>
  );
}

/**
 * Settings › AI apps (lot 3): paperclip as a connector in Claude, ChatGPT or another app
 * that speaks MCP. The app signs in here like a person would, and acts as you. Lot 29: the
 * main way to use AI with paperclip, so it comes first, with how to connect each app.
 */
export function ConnectedAppsCard() {
  const toast = useToast();
  const apps = useConnectedApps();
  const [busy, setBusy] = useState('');
  const mcpUrl = apps.data?.mcpUrl;
  const connected = apps.data?.apps ?? [];

  async function disconnect(clientId: string, name: string) {
    setBusy(clientId);
    try { await disconnectApp(clientId); toast(t('{name} is disconnected.', { name })); } catch (e) { toast(errorText(e)); } finally { setBusy(''); }
  }
  // What to ask first, once an app is connected: it reads, and changes nothing.
  const firstAsk = t('List my paperclip projects, then read the board of the most recent one and tell me what is missing to finish it.');
  const copy = (text: string, done: string) => {
    void navigator.clipboard.writeText(text).then(() => toast(done), () => toast(t('Select the text and copy it.')));
  };

  return (
    <section className="card" id="apps">
      <h2>{t('AI apps')}</h2>
      {apps.isPending && <Spinner />}
      {apps.isError && <p className="form-error">{errorText(apps.error)}</p>}
      {apps.data && !mcpUrl && <p className="muted">{t('Connecting AI apps needs this server on an HTTPS address (APP_URL).')}</p>}
      {mcpUrl && (
        <>
          <p className="muted">
            {t('Work on your boards from ChatGPT, Claude or another app that takes MCP connectors: it reads your projects and your library, and changes the boards you can edit, as you. Each change shows in the board’s history under the app’s name.')}
          </p>
          <div className="row">
            <input className="input grow" readOnly value={mcpUrl} aria-label={t('Connector address')} onFocus={(e) => e.currentTarget.select()} />
            <Button onClick={() => copy(mcpUrl, t('Address copied.'))}><Copy size={16} /> {t('Copy')}</Button>
          </div>
          <ol className="apps-steps">
            <li><strong>ChatGPT</strong>: {t('in Settings, Apps, turn on developer mode (in the advanced settings), then create an app with this address and OAuth, and sign in here when ChatGPT asks.')}</li>
            <li><strong>Claude</strong>: {t('in Settings, Connectors, add a custom connector with this address, then connect it and sign in here.')}</li>
            <li>{t('When paperclip gains tools, refresh the connector in the app (or connect it again) so the app sees them.')}</li>
          </ol>
          {connected.length > 0 ? (
            <>
              <ul className="ai-list">
                {connected.map((a) => (
                  <li key={a.clientId} className="ai-item">
                    <div className="ai-item__head">
                      <div>
                        <strong>{a.name}</strong>
                        <div className="panel__meta">{t('Connected {when}', { when: when(a.connectedAt) })}{a.lastUsedAt ? ` · ${t('last signed in {ago}', { ago: ago(a.lastUsedAt) })}` : ''}</div>
                      </div>
                      <Button size="sm" variant="ghost" disabled={busy === a.clientId} onClick={() => disconnect(a.clientId, a.name)}><Unplug size={15} /> {t('Disconnect')}</Button>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="apps-first">
                <p className="panel__meta">{t('A first thing to ask it:')}</p>
                <blockquote>{firstAsk}</blockquote>
                <div><Button size="sm" onClick={() => copy(firstAsk, t('Copied.'))}><Copy size={15} /> {t('Copy')}</Button></div>
              </div>
            </>
          ) : <p className="panel__meta">{t('No app is connected.')}</p>}
        </>
      )}
    </section>
  );
}
