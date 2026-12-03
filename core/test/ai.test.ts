import { describe, expect, it } from 'vitest';
import { aiActor, appActor, boardOutline, chatModels, describeOps, suggestedModel } from '../src/ai.ts';
import { emptyBoard, type Board, type Capsule } from '../src/model.ts';

const at = '2026-01-01T00:00:00.000Z';
const by = { kind: 'user' as const, id: 'u1', name: 'Ann' };

function capsule(id: string, topic: string, order: number, extra: Partial<Capsule> = {}): Capsule {
  return {
    id, topic, order, title: `Capsule ${id}`, type: 'quote', status: 'new', detail: '', source: 'Arendt 1958', link: '', ref: '', next: '',
    check: '', optional: false, image: null, aiRequest: null, sourceId: null, locator: '', origin: by, history: [], createdAt: at,
    updatedAt: at, ...extra,
  } as Capsule;
}

function board(capsules: Capsule[]): Board {
  const b = emptyBoard([{ id: 't-a', title: 'Alpha', blurb: 'The opening' }, { id: 't-b', title: 'Beta', blurb: '' }]);
  return { ...b, capsules };
}

describe('the board as an AI reads it', () => {
  it('lists topics in order, the inbox only when it holds something, and capsules by their order', () => {
    const b = board([capsule('c2', 't-a', 2), capsule('c1', 't-a', 1, { status: 'ready', check: 'the date', optional: true })]);
    const { text, truncated } = boardOutline(b, new Map());
    expect(truncated).toBe(false);
    expect(text).not.toContain('inbox');
    expect(text.indexOf('## Topic t-a: Alpha (The opening)')).toBeLessThan(text.indexOf('## Topic t-b'));
    expect(text.indexOf('- c1')).toBeLessThan(text.indexOf('- c2'));
    expect(text).toContain('- c1 [Quote · Ready · to check: the date · optional] Capsule c1');
    expect(text).toContain('## Topic t-b: Beta\n(no capsules)');
  });

  it('shows the inbox and capsules whose topic is gone, rather than losing them', () => {
    const { text } = boardOutline(board([capsule('c1', 'inbox', 1), capsule('c2', 't-gone', 1)]), new Map());
    expect(text).toContain('## Topic inbox: Unsorted (the inbox: material not sorted yet)');
    expect(text).toContain('## Topic t-gone: t-gone\n- c2');
  });

  it('says which capsules hold a picture, uploaded or still to upload (lot 25)', () => {
    const b = board([
      capsule('c1', 't-a', 1, { image: 'file:f_abc' }), capsule('c2', 't-a', 2, { image: 'fig1.png' }),
      capsule('c3', 't-a', 3, { image: 'https://example.org/a.png' }), capsule('c4', 't-a', 4),
    ]);
    const { text } = boardOutline(b, new Map());
    expect(text).toContain('- c1 [Quote · Not started · picture] Capsule c1');
    expect(text).toContain('- c2 [Quote · Not started · picture not uploaded] Capsule c2');
    expect(text).toContain('- c3 [Quote · Not started · picture] Capsule c3');
    expect(text).toContain('- c4 [Quote · Not started] Capsule c4');
  });

  it('names the source a capsule cites, with its locator and id', () => {
    const b = board([capsule('c1', 't-a', 1, { sourceId: 's1', locator: 'p. 12' })]);
    expect(boardOutline(b, new Map([['s1', 'Kahneman 2011, “Thinking”']])).text).toContain('(cites Kahneman 2011, “Thinking”, p. 12; source s1)');
  });

  it('cuts details shorter, then leaves them out, to stay within the budget, and says so', () => {
    const long = 'word '.repeat(200);
    const b = board(Array.from({ length: 30 }, (_, i) => capsule(`c${i}`, 't-a', i, { detail: long })));
    const full = boardOutline(b, new Map(), 1_000_000);
    expect(full.truncated).toBe(false);
    const cut = boardOutline(b, new Map(), 4000);
    expect(cut.truncated).toBe(true);
    expect(cut.text.length).toBeLessThanOrEqual(4000 + 60);
    expect(cut.text).toContain('- c29');
  });
});

describe('changes in plain words', () => {
  it('names topics and capsules, including ones added earlier in the same list', () => {
    const b = board([capsule('c1', 't-a', 1, { title: 'Herbert Simon on attention' })]);
    const lines = describeOps(b, [
      { op: 'addTopic', topic: { id: 't-new', title: 'Counterarguments' } },
      { op: 'moveCapsule', id: 'c1', topic: 't-new', before: null },
      { op: 'updateCapsule', id: 'c1', patch: { status: 'ready' } },
      { op: 'updateCapsule', id: 'c1', patch: { title: 'Simon', detail: 'x' } },
      { op: 'deleteCapsule', id: 'c1' },
    ]);
    expect(lines).toEqual([
      'Add the topic “Counterarguments”',
      'Move “Herbert Simon on attention” to “Counterarguments”',
      'Mark “Herbert Simon on attention” as ready',
      'Edit “Herbert Simon on attention”: title, detail',
      'Move “Simon” to the trash',
    ]);
  });
});

describe('models and actors', () => {
  it('offers only chat models, and suggests Claude when the key can use it', () => {
    expect(chatModels(['gpt-x', 'text-embedding-3', 'whisper-1', 'dall-e-3'])).toEqual(['gpt-x']);
    expect(suggestedModel('anthropic', ['claude-haiku-5-5', 'claude-sonnet-5-5'])).toBe('claude-sonnet-5-5');
    expect(suggestedModel('openrouter', ['x/y', 'anthropic/claude-opus-5-5'])).toBe('anthropic/claude-opus-5-5');
    expect(suggestedModel('openai', ['text-embedding-3', 'gpt-x'])).toBe('gpt-x');
    // Newest first, as OpenAI lists them: video, Responses-only and dated variants are passed over.
    expect(suggestedModel('openai', ['sora-2', 'gpt-5-codex', 'gpt-5-pro', 'gpt-5.1-2026-01-01', 'gpt-5.1', 'gpt-5'])).toBe('gpt-5.1');
    expect(chatModels(['sora-2', 'gpt-5-codex', 'o3-deep-research', 'gpt-5'], 'openai')).toEqual(['gpt-5']);
    expect(chatModels(['openai/gpt-5-codex'], 'openrouter')).toEqual(['openai/gpt-5-codex']);
    expect(suggestedModel('ollama', [])).toBeNull();
  });

  it('credits changes to the AI or the app, never to a person', () => {
    expect(aiActor('anthropic', 'claude-opus-5-5')).toEqual({ kind: 'ai', id: 'ai:anthropic:claude-opus-5-5', name: 'Claude (claude-opus-5-5)' });
    expect(aiActor('openrouter', 'anthropic/claude-sonnet-5-5').name).toBe('Claude (claude-sonnet-5-5)');
    expect(aiActor('ollama', 'qwen2.5:14b').name).toBe('AI (qwen2.5:14b)');
    expect(appActor('abc', 'Claude')).toEqual({ kind: 'ai', id: 'app:abc', name: 'Claude' });
    expect(appActor('abc', '').name).toBe('AI app');
  });
});
