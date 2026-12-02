import { useState, type FormEvent } from 'react';
import { Copy, Plug, Unplug } from 'lucide-react';
import { AI_PROVIDERS, chatModels, type AiProviderId } from '@paperclip/core/ai';
import { Button, Field, Spinner, useToast } from '../components/ui.tsx';
import { ago, when } from '../lib/format.ts';
import { errorText } from '../server/client.ts';
import {
  addConnection, disconnectApp, removeConnection, updateConnection, useAiSettings, useConnectedApps, useModels, type AiConnection,
} from '../server/ai.ts';

/**
 * Settings › AI (lot 3): the AI providers you connected with your own key. Keys go to the
 * server, which checks them with the provider and keeps them sealed; they never come back.
 */
export function AiConnectionsCard() {
  const settings = useAiSettings();
  const connections = settings.data?.connections ?? [];
  const [adding, setAdding] = useState(false);
  return (
    <section className="card" id="ai">
      <h2>AI</h2>
      <p className="muted">
        Connect an AI with your own key to ask it about a board, have it propose changes, and format sources.
        Your key is checked with the provider, kept encrypted on this server, and never shown again.
      </p>
      {settings.isPending && <Spinner />}
      {settings.isError && <p className="form-error">{errorText(settings.error)}</p>}
      {connections.length > 0 && (
        <ul className="ai-list">
          {connections.map((c) => <ConnectionRow key={c.id} c={c} many={connections.length > 1} />)}
        </ul>
      )}
      {settings.data && (adding || !connections.length
        ? <AddConnection ollama={settings.data.ollama} onDone={() => setAdding(false)} canCancel={connections.length > 0} />
        : <div><Button onClick={() => setAdding(true)}><Plug size={16} /> Connect another AI</Button></div>)}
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
          <strong>{c.label}</strong> <span className="muted">· {c.model}</span>
          {c.isDefault && many && <span className="tag">Default</span>}
          {!c.usable && <span className="tag tag--danger">Not usable</span>}
          <div className="panel__meta">
            {c.keyHint ? `Key …${c.keyHint} · ` : ''}Connected {when(c.createdAt)}{c.lastUsedAt ? ` · last used ${ago(c.lastUsedAt)}` : ''}
          </div>
        </div>
        <div className="row">
          <Button size="sm" variant="ghost" onClick={() => setMode(mode === 'model' ? null : 'model')}>Model</Button>
          {c.provider !== 'ollama' && <Button size="sm" variant="ghost" onClick={() => setMode(mode === 'key' ? null : 'key')}>Key</Button>}
          {many && !c.isDefault && <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => updateConnection(c.id, { isDefault: true }), `${c.label} is now your default AI.`)}>Make default</Button>}
          <Button size="sm" variant="ghost" onClick={() => setMode(mode === 'remove' ? null : 'remove')}>Remove</Button>
        </div>
      </div>
      {!c.usable && (
        <p className="callout callout--warning">
          {c.provider === 'ollama' ? 'This server no longer offers Ollama.' : 'Its key can no longer be read on this server (its secret changed). Give the key again.'}
        </p>
      )}
      {mode === 'model' && (
        models.isPending ? <Spinner label="Asking the provider for its models" />
          : models.isError ? <p className="form-error">{errorText(models.error)}</p>
            : (
              <div className="row">
                <select className="input grow" aria-label="Model" value={c.model} disabled={busy}
                  onChange={(e) => run(() => updateConnection(c.id, { model: e.target.value }), `Now using ${e.target.value}.`)}>
                  {[...new Set([c.model, ...(models.data ?? [])])].map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
            )
      )}
      {mode === 'key' && (
        <form className="row" onSubmit={(e) => { e.preventDefault(); void run(() => updateConnection(c.id, { key: key.trim() }), 'Key replaced.'); }}>
          <input className="input grow" type="password" autoComplete="off" placeholder="The new key" aria-label="New key" value={key} onChange={(e) => setKey(e.target.value)} />
          <Button type="submit" disabled={busy || !key.trim()}>Check and save</Button>
        </form>
      )}
      {mode === 'remove' && (
        <div className="row">
          <span>Remove {c.label}? Your chats stay.</span>
          <Button size="sm" variant="danger" disabled={busy} onClick={() => run(() => removeConnection(c.id), `${c.label} removed.`)}>Remove</Button>
          <Button size="sm" onClick={() => setMode(null)}>Cancel</Button>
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
      toast(`${r.connection.label} connected, using ${r.connection.model}.`);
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
      <div className="seg" role="radiogroup" aria-label="Provider">
        {offered.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={provider === p.id} aria-pressed={provider === p.id}
            onClick={() => { setProvider(p.id); setError(''); setModel(''); }}>{p.label}</button>
        ))}
      </div>
      {info.needsKey ? (
        <Field label="API key" htmlFor="ai-key" hint={<>Create one at <a href={info.keyUrl} target="_blank" rel="noreferrer">{new URL(info.keyUrl).host}</a>. Using it is billed to your account there.</>}>
          <input id="ai-key" type="password" autoComplete="off" placeholder={info.keyPlaceholder} value={key} onChange={(e) => setKey(e.target.value)} />
        </Field>
      ) : (
        <Field label="Model" htmlFor="ai-model" hint="Runs on this server: nothing leaves it.">
          {ollamaModels.isPending ? <Spinner /> : ollamaModels.isError ? <p className="form-error">{errorText(ollamaModels.error)}</p> : (
            <select id="ai-model" value={model} onChange={(e) => setModel(e.target.value)}>
              <option value="">Suggested</option>
              {chatModels(ollamaModels.data ?? []).map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          )}
        </Field>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="row">
        <Button type="submit" variant="primary" disabled={busy || (info.needsKey && !key.trim())}>
          {busy ? <><Spinner label="Checking" /> Checking…</> : <><Plug size={16} /> Connect</>}
        </Button>
        {canCancel && <Button onClick={onDone}>Cancel</Button>}
      </div>
    </form>
  );
}

/**
 * Settings › AI apps (lot 3): paperclip as a connector in Claude, ChatGPT or another app
 * that speaks MCP. The app signs in here like a person would, and acts as you.
 */
export function ConnectedAppsCard() {
  const toast = useToast();
  const apps = useConnectedApps();
  const [busy, setBusy] = useState('');
  const mcpUrl = apps.data?.mcpUrl;
  const connected = apps.data?.apps ?? [];

  async function disconnect(clientId: string, name: string) {
    setBusy(clientId);
    try { await disconnectApp(clientId); toast(`${name} is disconnected.`); } catch (e) { toast(errorText(e)); } finally { setBusy(''); }
  }

  return (
    <section className="card" id="apps">
      <h2>AI apps</h2>
      {apps.isPending && <Spinner />}
      {apps.isError && <p className="form-error">{errorText(apps.error)}</p>}
      {apps.data && !mcpUrl && <p className="muted">Connecting AI apps needs this server on an HTTPS address (APP_URL).</p>}
      {mcpUrl && (
        <>
          <p className="muted">
            Use your boards from Claude, ChatGPT or another app that takes MCP connectors: add a custom connector with this
            address, then sign in here when the app asks. It can then read your projects and library, and change the boards you can edit, as you.
          </p>
          <div className="row">
            <input className="input grow" readOnly value={mcpUrl} aria-label="Connector address" onFocus={(e) => e.currentTarget.select()} />
            <Button onClick={() => { void navigator.clipboard.writeText(mcpUrl).then(() => toast('Address copied.'), () => toast('Select the address and copy it.')); }}>
              <Copy size={16} /> Copy
            </Button>
          </div>
          {connected.length > 0 ? (
            <ul className="ai-list">
              {connected.map((a) => (
                <li key={a.clientId} className="ai-item">
                  <div className="ai-item__head">
                    <div>
                      <strong>{a.name}</strong>
                      <div className="panel__meta">Connected {when(a.connectedAt)}{a.lastUsedAt ? ` · last signed in ${ago(a.lastUsedAt)}` : ''}</div>
                    </div>
                    <Button size="sm" variant="ghost" disabled={busy === a.clientId} onClick={() => disconnect(a.clientId, a.name)}><Unplug size={15} /> Disconnect</Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="panel__meta">No app is connected.</p>}
        </>
      )}
    </section>
  );
}
