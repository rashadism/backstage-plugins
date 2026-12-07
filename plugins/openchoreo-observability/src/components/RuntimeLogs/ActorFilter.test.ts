import { actorsOf, filterByActor } from './ActorFilter';
import type { LogEntry } from './types';

const line = (containerName?: string): LogEntry => ({
  log: 'hello',
  metadata: { containerName },
});

describe('the actor filter', () => {
  const logs = [line('actor-b'), line('actor-a'), line('actor-b'), line()];

  it('lists each actor once, sorted', () => {
    expect(actorsOf(logs)).toEqual(['actor-a', 'actor-b']);
  });

  it('keeps only the chosen actor, or everything when none is chosen', () => {
    expect(filterByActor(logs, 'actor-b')).toHaveLength(2);
    expect(filterByActor(logs, 'actor-missing')).toHaveLength(0);
    expect(filterByActor(logs)).toHaveLength(4);
  });
});
