import { describe, expect, it } from 'vitest';
import { applyOp, type Op } from '../src/ops.ts';
import { emptyBoard, type Actor, type Board } from '../src/model.ts';
import { BUILT_IN_PROMPTS, cleanPrompt, fillPrompt, promptVariables, targetCapsules, usesVariable } from '../src/prompts.ts';
import { defaultWriting, type CiteSource } from '../src/writing.ts';

const me: Actor = { kind: 'user', id: 'u1', name: 'Me' };
const run = (b: Board, ...ops: Op[]) => ops.reduce((acc, op, i) => applyOp(acc, op, { at: new Date(Date.UTC(2026, 11, 2, 9, i)).toISOString(), by: me }), b);
const arendt: CiteSource = { id: 'src_a', kind: 'book', title: 'The Human Condition', authors: ['Hannah Arendt'], year: 1958, publishedIn: '', publisher: '', doi: '', url: '', pages: '', accessed: '' };

const board = run(
  emptyBoard([{ id: 't-one', title: 'One', blurb: 'Why it matters.' }, { id: 't-two', title: 'Two' }], { ...defaultWriting('article'), style: 'Plain, for students.', length: 1500 }),
  { op: 'addCapsule', capsule: { id: 'c-1', title: 'Action', topic: 't-one', type: 'quote', detail: 'Action needs others.', sourceId: 'src_a', locator: 'p. 7' } },
  { op: 'addCapsule', capsule: { id: 'c-2', title: 'Labour', topic: 't-one', type: 'study', text: 'Labour is *cyclical*.' } },
  { op: 'addCapsule', capsule: { id: 'c-3', title: 'Later', topic: 't-two', type: 'idea' } },
  { op: 'addCapsule', capsule: { id: 'c-4', title: 'Loose', type: 'idea' } },
);
const sources = new Map([[arendt.id, arendt]]);

describe('writing prompts (lot 4)', () => {
  it('cover a block, a section or the piece in board order, never Unsorted', () => {
    expect(targetCapsules(board, { kind: 'block', capsuleId: 'c-2' }).map((c) => c.id)).toEqual(['c-2']);
    expect(targetCapsules(board, { kind: 'topic', topicId: 't-one' }).map((c) => c.id)).toEqual(['c-1', 'c-2']);
    expect(targetCapsules(board, { kind: 'piece' }).map((c) => c.id)).toEqual(['c-1', 'c-2', 'c-3']);
  });

  it('fill their variables from the board and its sources', () => {
    const v = promptVariables(board, sources, { kind: 'topic', topicId: 't-one' });
    expect(v.topic).toBe('One (Why it matters.)');
    expect(v.capsules).toContain('[c-1] Action (Quote)\nMaterial: Action needs others.\nCites: Hannah Arendt, The Human Condition, 1958, p. 7.\nNot written yet.');
    expect(v.capsules).toContain('[c-2] Labour (Study by others)\nWritten so far:\nLabour is *cyclical*.');
    expect(v.sources).toBe('- Hannah Arendt, The Human Condition, 1958.');
    expect(v.text).toBe('[c-2]\nLabour is cyclical.');
    expect(v.outline).toBe('Article or essay.\nOne\n  - Action\n  - Labour (3 words written)\nTwo\n  - Later');
    expect(v.style).toBe('Plain, for students, in English');
    expect(v.length).toBe('about 1500 words for the whole piece (3 written so far)');
  });

  it('fill what they name and leave unknown variables as written', () => {
    expect(fillPrompt('Write {{topic}} in {{ style }}; {{nope}}.', { topic: 'One', style: 'plain' })).toBe('Write One in plain; {{nope}}.');
    expect(usesVariable('a {{ capsules }} b', 'capsules')).toBe(true);
    expect(fillPrompt('{{toString}}', {})).toBe('{{toString}}');
  });

  it('check a custom prompt before it is stored', () => {
    expect(cleanPrompt({ name: '  Punchier \n opening ', body: ' Make {{text}} punchier. ', scope: ['topic', 'block', 'x'], answers: 'text' }))
      .toEqual({ name: 'Punchier opening', body: 'Make {{text}} punchier.', scope: ['block', 'topic'], answers: 'text' });
    expect(() => cleanPrompt({ name: 'x', body: '', scope: ['block'], answers: 'text' })).toThrow('A prompt needs a text');
    expect(() => cleanPrompt({ name: 'x', body: 'y', scope: [], answers: 'text' })).toThrow('Say where the prompt runs');
    expect(() => cleanPrompt({ name: 'x', body: 'y', scope: ['block'], answers: 'html' })).toThrow('Say what the prompt answers');
  });

  it('are all valid, and every variable they use is one paperclip fills', () => {
    const vars = promptVariables(board, sources, { kind: 'piece' });
    for (const p of BUILT_IN_PROMPTS) {
      expect(() => cleanPrompt(p)).not.toThrow();
      expect(fillPrompt(p.body, vars)).not.toMatch(/\{\{/);
    }
  });
});
