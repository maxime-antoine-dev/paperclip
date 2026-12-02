// Writing (lot 4): the prompts people write, and drafts and checks from your AI. A draft is
// only suggestions: accepting one is an ordinary change to the board, made by you.

import { useQuery } from '@tanstack/react-query';
import { client, unwrap, type Schemas } from './client.ts';
import { keys, queryClient } from './query-client.ts';

export type CustomPrompt = Schemas['PromptDto'];
export type WriteResult = Schemas['WriteAiResultDto'];
export type WriteSuggestion = Schemas['WriteSuggestionDto'];
export type SavePrompt = Schemas['SavePromptDto'];

/** Your prompts, and those the project's members shared with it. */
export function usePrompts(projectId: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.prompts(projectId),
    enabled,
    queryFn: async () => (await unwrap(client.GET('/api/prompts', { params: { query: { project: projectId } } }))).prompts,
  });
}

const changed = () => queryClient.invalidateQueries({ queryKey: keys.promptsAll });

export async function savePrompt(id: string | null, body: SavePrompt): Promise<CustomPrompt> {
  const r = id
    ? await unwrap(client.PATCH('/api/prompts/{pid}', { params: { path: { pid: id } }, body }))
    : await unwrap(client.POST('/api/prompts', { body }));
  await changed();
  return r.prompt;
}

export async function deletePrompt(id: string): Promise<void> {
  await unwrap(client.DELETE('/api/prompts/{pid}', { params: { path: { pid: id } } }));
  await changed();
}

/** Runs a prompt on a block or a section. Nothing is saved. */
export function runWrite(projectId: string, body: Schemas['WriteAiDto'], signal?: AbortSignal): Promise<WriteResult> {
  return unwrap(client.POST('/api/projects/{id}/write', { params: { path: { id: projectId } }, body, signal }));
}
