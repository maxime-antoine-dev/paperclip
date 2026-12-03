// AI (lot 3): your connections to AI providers, the chat in a project and its proposals,
// formatting a source, chart help (lot 8), and the AI apps connected over MCP. Needs a
// connection: nothing here works offline, and nothing is kept on the device.

import { useQuery } from '@tanstack/react-query';
import type { AiProviderId } from '@paperclip/core/ai';
import { apiErrorOf, client, unwrap, NetworkError, type Schemas } from './client.ts';
import { keys, queryClient } from './query-client.ts';
import { t } from '../lib/i18n.ts';
import { useSession } from '../lib/session.tsx';

export type AiConnection = Schemas['AiConnectionDto'];
export type AiSettings = Schemas['AiSettingsDto'];
export type ChatMessage = Schemas['ChatMessageDto'];
export type Proposal = Schemas['ProposalDto'];
export type Chat = Schemas['ChatDto'];
export type FormattedSource = Schemas['FormattedSourceDto'];
export type ConnectedApps = Schemas['ConnectedAppsDto'];
export type ChartIdea = Schemas['ChartIdeaDto'];

export function useAiSettings(enabled = true) {
  // Every change to the connections refetches it (settingsChanged), so it can be kept a while:
  // the AI buttons of each block ask for it.
  return useQuery({ queryKey: keys.aiSettings, enabled, staleTime: 5 * 60_000, queryFn: () => unwrap(client.GET('/api/ai/connections')) });
}

/**
 * Lot 29: whether the AI inside paperclip can run for this person: they connected one that
 * works (their own key, or this server's Ollama). False until that is known, so no AI button
 * shows and then goes, and false for someone not signed in. An AI app connected over MCP
 * does not count: these buttons cannot reach it.
 */
export function useHasAi(): boolean {
  const { me } = useSession();
  const settings = useAiSettings(Boolean(me));
  return Boolean(me) && (settings.data?.connections ?? []).some((c) => c.usable);
}

/**
 * Lot 29: whether some AI can take up a capsule's request: the one inside paperclip, or an
 * AI app connected over MCP (lot 31 has apps answer requests).
 */
export function useAnyAi(): boolean {
  const { me } = useSession();
  const inApp = useHasAi();
  const apps = useConnectedApps(Boolean(me));
  return inApp || (Boolean(me) && (apps.data?.apps.length ?? 0) > 0);
}

const settingsChanged = () => queryClient.invalidateQueries({ queryKey: keys.aiSettings });

/** Checks the key with the provider, then saves the connection. Answers the models the key can use. */
export async function addConnection(body: { provider: AiProviderId; key?: string; model?: string }) {
  const r = await unwrap(client.POST('/api/ai/connections', { body }));
  await settingsChanged();
  return r;
}

export async function updateConnection(cid: string, body: { model?: string; isDefault?: boolean; key?: string }) {
  const r = await unwrap(client.PATCH('/api/ai/connections/{cid}', { params: { path: { cid } }, body }));
  await settingsChanged();
  return r.connection;
}

export async function removeConnection(cid: string) {
  await unwrap(client.DELETE('/api/ai/connections/{cid}', { params: { path: { cid } } }));
  await settingsChanged();
}

/** The chat models of a connection, asked of its provider; null asks this server's Ollama. */
export function useModels(cid: string | null, enabled: boolean) {
  return useQuery({
    queryKey: keys.aiModels(cid ?? 'ollama'),
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async () => (cid
      ? await unwrap(client.GET('/api/ai/connections/{cid}/models', { params: { path: { cid } } }))
      : await unwrap(client.GET('/api/ai/ollama/models'))).models,
  });
}

/** Citation fields for a pasted reference or one of your sources. Nothing is saved. */
export function formatSource(body: { text: string } | { sourceId: string }) {
  return unwrap(client.POST('/api/ai/format-source', { body }));
}

/**
 * Charts from your AI (lot 8): "suggest" some for the data, or "change" one as asked in
 * words. It is sent the summary of the data (core summarizeTable), never the file.
 */
export function chartAi(body: Schemas['ChartAiDto']) {
  return unwrap(client.POST('/api/ai/chart', { body }));
}

export function useChat(projectId: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.chat(projectId),
    enabled,
    queryFn: () => unwrap(client.GET('/api/projects/{id}/chat', { params: { path: { id: projectId } } })),
  });
}

export type ChatEvent =
  | { type: 'start'; question: ChatMessage; answerId: string }
  | { type: 'text'; text: string }
  | { type: 'tool'; label: string }
  | { type: 'proposal'; proposal: Proposal }
  | { type: 'done'; answer: ChatMessage }
  | { type: 'error'; code: string; message: string };

/**
 * Asks a question and calls `on` with each event of the answer as it streams. Resolves when
 * the answer ends; aborting the signal stops the AI on the server too. A refusal before the
 * stream starts (no connection, busy) throws an ApiError.
 */
export async function sendChat(projectId: string, text: string, on: (e: ChatEvent) => void, signal: AbortSignal): Promise<void> {
  let r: { response: Response };
  try {
    r = await client.POST('/api/projects/{id}/chat', { params: { path: { id: projectId } }, body: { text }, parseAs: 'stream', signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') return;
    throw new NetworkError(t('No connection to the server.'));
  }
  const res = r.response;
  if (!res.ok) {
    throw apiErrorOf(res, (await res.json().catch(() => null)) as { error?: string; code?: string } | null);
  }
  if (!res.body) return;
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      let cut: number;
      while ((cut = buffer.indexOf('\n\n')) >= 0) {
        const frame = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        const data = frame.split('\n').filter((l) => l.startsWith('data: ')).map((l) => l.slice(6)).join('\n');
        if (data) on(JSON.parse(data) as ChatEvent);
      }
    }
  } catch (e) {
    if ((e as Error).name !== 'AbortError') throw new NetworkError(t('The connection to the server was lost.'));
  }
}

export async function decideProposal(projectId: string, pid: string, accept: boolean): Promise<Proposal> {
  const r = await unwrap(client.POST('/api/projects/{id}/chat/proposals/{pid}', { params: { path: { id: projectId, pid } }, body: { accept } }));
  return r.proposal;
}

export async function clearChat(projectId: string) {
  await unwrap(client.DELETE('/api/projects/{id}/chat', { params: { path: { id: projectId } } }));
  queryClient.setQueryData<Chat>(keys.chat(projectId), { messages: [], proposals: [] });
}

export function useConnectedApps(enabled = true) {
  // An app is connected from the app itself, in another tab: coming back here refetches it.
  return useQuery({ queryKey: keys.apps, enabled, staleTime: 60_000, queryFn: () => unwrap(client.GET('/api/apps')) });
}

export async function disconnectApp(clientId: string) {
  await unwrap(client.DELETE('/api/apps/{clientId}', { params: { path: { clientId } } }));
  await queryClient.invalidateQueries({ queryKey: keys.apps });
}
