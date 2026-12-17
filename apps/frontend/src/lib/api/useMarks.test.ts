import { describe, expect, it, vi } from 'vitest';
import { createMarkQueue } from './useMarks.ts';

/** A request that ends when the test says so. */
function request(log: string[], name: string) {
  let end!: (ok: boolean) => void;
  const done = new Promise<void>((resolve, reject) => {
    end = (ok) => (ok ? resolve() : reject(new Error(name)));
  });
  return {
    send: () => {
      log.push(name);
      return done;
    },
    end,
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(fresh = true) {
  const log: string[] = [];
  const onDone = vi.fn();
  const onError = vi.fn();
  const queue = createMarkQueue({
    refresh: async () => {
      log.push('refresh');
      return fresh;
    },
    onError,
    onSaved: () => log.push('saved'),
    onDone,
  });
  return { log, onDone, onError, queue };
}

describe('createMarkQueue', () => {
  it('sends quick clicks one at a time, in order, then loads the screen once', async () => {
    const { log, onDone, queue } = setup();
    const a = request(log, 'a');
    const b = request(log, 'b');
    const c = request(log, 'c');
    queue.add('a', a.send);
    queue.add('b', b.send);
    queue.add('c', c.send);
    expect(log).toEqual(['a']);
    a.end(true);
    await settle();
    expect(log).toEqual(['a', 'b']);
    b.end(true);
    await settle();
    c.end(true);
    await settle();
    expect(log).toEqual(['a', 'b', 'c', 'saved', 'refresh']);
    expect(onDone).toHaveBeenCalledOnce();
    expect(onDone).toHaveBeenCalledWith(true, new Set());
  });

  it('sends the undo of a row after its mark, and only the last of changes still waiting', async () => {
    const { log, queue } = setup();
    const mark = request(log, 'mark a');
    queue.add('a', mark.send);
    // While "mark a" is sent: undo, mark again, undo. Only the last one waits.
    for (const name of ['undo a', 'mark a again', 'last undo a']) {
      const next = request(log, name);
      queue.add('a', next.send);
      next.end(true);
    }
    mark.end(true);
    await settle();
    expect(log).toEqual(['mark a', 'last undo a', 'saved', 'refresh']);
  });

  it('goes on after a failure and reports which key failed', async () => {
    const { log, onDone, onError, queue } = setup(false);
    const a = request(log, 'a');
    const b = request(log, 'b');
    queue.add('a', a.send);
    queue.add('b', b.send);
    a.end(false);
    await settle();
    b.end(true);
    await settle();
    expect(onError).toHaveBeenCalledOnce();
    expect(log).toEqual(['a', 'b', 'saved', 'refresh']);
    expect(onDone).toHaveBeenCalledWith(false, new Set(['a']));
  });

  it('keeps the marks when a click comes while the screen loads again', async () => {
    const log: string[] = [];
    const onDone = vi.fn();
    let loaded!: (fresh: boolean) => void;
    const queue = createMarkQueue({
      refresh: () => new Promise((resolve) => (loaded = resolve)),
      onError: () => {},
      onSaved: () => {},
      onDone,
    });
    const a = request(log, 'a');
    queue.add('a', a.send);
    a.end(true);
    await settle();
    const b = request(log, 'b');
    queue.add('b', b.send); // while loading
    loaded(true);
    await settle();
    expect(onDone).not.toHaveBeenCalled();
    b.end(true);
    await settle();
    loaded(true);
    await settle();
    expect(onDone).toHaveBeenCalledOnce();
  });
});
