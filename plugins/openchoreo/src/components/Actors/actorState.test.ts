import type {
  AteSession,
  AteTemplateStatus,
} from '@openchoreo/backstage-plugin-common';
import {
  actionBlocked,
  countActors,
  describeActor,
  describeSleep,
  describeTemplate,
  filterActors,
  formatDuration,
} from './actorState';

const session = (over: Partial<AteSession>): AteSession => ({
  id: 'b4c7157d-edb4-4b88-aa74-90dcbaf4846b',
  state: 'Ready',
  revision: 'r-1',
  createdAt: '2026-12-08T10:00:00Z',
  lastActivity: '2026-12-08T10:05:00Z',
  ...over,
});

describe('describeActor', () => {
  it('shows what Agent Substrate reports for a ready session', () => {
    expect(describeActor(session({ actorState: 'Running' })).bucket).toBe(
      'running',
    );
    expect(describeActor(session({ actorState: 'Suspended' })).bucket).toBe(
      'suspended',
    );
    expect(describeActor(session({ actorState: 'Resuming' }))).toEqual({
      label: 'Resuming',
      status: 'info',
      bucket: 'other',
    });
  });

  it('counts crashed and lost actors as failed', () => {
    expect(describeActor(session({ actorState: 'Crashed' })).bucket).toBe(
      'failed',
    );
    expect(describeActor(session({ state: 'Lost' })).bucket).toBe('failed');
  });

  it('does not guess when the actor could not be read', () => {
    expect(describeActor(session({})).label).toBe('Unknown');
  });
});

describe('actionBlocked', () => {
  it('allows suspend only on a running actor', () => {
    expect(
      actionBlocked('suspend', session({ actorState: 'Running' })),
    ).toBeUndefined();
    expect(
      actionBlocked('suspend', session({ actorState: 'Suspended' })),
    ).toMatch(/suspended/);
  });

  it('allows wake only on a suspended actor', () => {
    expect(
      actionBlocked('wake', session({ actorState: 'Suspended' })),
    ).toBeUndefined();
    expect(actionBlocked('wake', session({ state: 'Failed' }))).toMatch(
      /failed/,
    );
  });

  it('allows delete unless a delete is under way', () => {
    expect(actionBlocked('delete', session({ state: 'Lost' }))).toBeUndefined();
    expect(actionBlocked('delete', session({ state: 'Deleting' }))).toMatch(
      /already/,
    );
  });
});

describe('countActors and filterActors', () => {
  const sessions = [
    session({ id: 'aaaa-1', actorState: 'Running' }),
    session({ id: 'bbbb-2', actorState: 'Suspended', revision: 'r-0' }),
    session({ id: 'cccc-3', state: 'Failed' }),
    session({ id: 'dddd-4', state: 'Creating' }),
  ];

  it('counts each bucket', () => {
    expect(countActors(sessions)).toEqual({
      all: 4,
      running: 1,
      suspended: 1,
      failed: 1,
      other: 1,
    });
  });

  it('combines the state, id and revision filters', () => {
    const ids = (state: any, search = '', revisions: string[] = []) =>
      filterActors(sessions, {
        state,
        search,
        revisions: new Set(revisions),
      }).map(s => s.id);
    expect(ids('all')).toHaveLength(4);
    expect(ids('suspended')).toEqual(['bbbb-2']);
    expect(ids('all', 'CCC')).toEqual(['cccc-3']);
    expect(ids('all', '', ['r-0'])).toEqual(['bbbb-2']);
    expect(ids('running', '', ['r-0'])).toEqual([]);
  });
});

describe('describeTemplate', () => {
  const template = (over: Partial<AteTemplateStatus>): AteTemplateStatus => ({
    name: 'notes',
    namespace: 'dp-ns',
    revisions: [],
    ...over,
  });
  const revision = (name: string, state: string, message?: string) => ({
    revision: name,
    state,
    message,
    createdAt: '2026-12-08T10:00:00Z',
    sleepTrigger: 'Idle',
    sessions: { total: 0, awake: 0, suspended: 0, failed: 0 },
  });

  it('is pending before the first revision', () => {
    expect(describeTemplate(template({})).label).toBe('Pending');
  });

  it('says which revision still serves while a new one builds', () => {
    const display = describeTemplate(
      template({
        readyRevision: 'r-1',
        revisions: [revision('r-2', 'Building'), revision('r-1', 'Ready')],
      }),
    );
    expect(display.label).toBe('Building');
    expect(display.message).toContain('r-1');
  });

  it('carries the reason a revision failed', () => {
    const display = describeTemplate(
      template({ revisions: [revision('r-2', 'Failed', 'image pull failed')] }),
    );
    expect(display).toMatchObject({
      label: 'Failed',
      message: 'image pull failed',
    });
  });
});

describe('describeSleep', () => {
  it('formats the idle period', () => {
    expect(describeSleep('Idle', 600)).toBe('Suspended after 10m idle');
    expect(describeSleep('Never')).toBe('Not suspended when idle');
    expect(formatDuration(7200)).toBe('2h');
    expect(formatDuration(90)).toBe('90s');
  });
});
