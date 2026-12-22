import { describe, expect, it, vi } from 'vitest';
import { createMarkQueue } from './useMarks.ts';

/** A request that ends when the test says so; it answers with its name. */
function request(log: string[], name: string) {
  let end!: (ok: boolean) => void;
  const done = new Promise<string>((resolve, reject) => {
    end = (ok) => (ok ? resolve(name) : reject(new Error(name)));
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
    onSaved: (answer) => void log.push(`saved ${String(answer)}`),
    onDone,
  });
  return { log, onDone, onError, queue };
}

describe('createMarkQueue', () => {
  it('sends quick clicks one at a time, in order, and uses each answer without loading again', async () => {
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
    expect(log).toEqual(['a', 'saved a', 'b']);
    b.end(true);
    await settle();
    c.end(true);
    await settle();
    expect(log).toEqual(['a', 'saved a', 'b', 'saved b', 'c', 'saved c']);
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
    expect(log).toEqual(['mark a', 'saved mark a', 'last undo a', 'saved last undo a']);
  });

  it('goes on after a failure, loads the screen again and reports which key failed', async () => {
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
    expect(log).toEqual(['a', 'b', 'saved b', 'refresh']);
    expect(onDone).toHaveBeenCalledWith(false, new Set(['a']));
  });

  it('reports every key of a change of several days that failed', async () => {
    const { log, onDone, queue } = setup(false);
    const several = request(log, 'several');
    queue.add(['day 1', 'day 2'], several.send);
    several.end(false);
    await settle();
    expect(onDone).toHaveBeenCalledWith(false, new Set(['day 1', 'day 2']));
  });

  it('waits for an answer to be used before the next change is sent', async () => {
    const log: string[] = [];
    let used!: () => void;
    const queue = createMarkQueue({
      refresh: async () => true,
      onError: () => {},
      onSaved: () => new Promise<void>((resolve) => (used = resolve)),
      onDone: () => log.push('done'),
    });
    const a = request(log, 'a');
    const b = request(log, 'b');
    queue.add('a', a.send);
    queue.add('b', b.send);
    a.end(true);
    await settle();
    expect(log).toEqual(['a']);
    used();
    await settle();
    expect(log).toEqual(['a', 'b']);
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
    a.end(false); // a failure: the screen loads again
    await settle();
    const b = request(log, 'b');
    queue.add('b', b.send); // while loading
    loaded(true);
    await settle();
    expect(onDone).not.toHaveBeenCalled();
    b.end(false);
    await settle();
    loaded(true);
    await settle();
    expect(onDone).toHaveBeenCalledOnce();
  });
});

describe('createMarkQueue with an answer it cannot use', () => {
  it('loads the screen again at the end, without an error', async () => {
    const log: string[] = [];
    const onDone = vi.fn();
    const onError = vi.fn();
    const queue = createMarkQueue({
      refresh: async () => {
        log.push('refresh');
        return true;
      },
      onError,
      onSaved: () => false, // e.g. a server of an older version
      onDone,
    });
    const a = request(log, 'a');
    queue.add('a', a.send);
    a.end(true);
    await settle();
    expect(log).toEqual(['a', 'refresh']);
    expect(onError).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledWith(true, new Set());
  });
});
