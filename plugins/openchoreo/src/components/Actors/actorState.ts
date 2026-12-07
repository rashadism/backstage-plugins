import type {
  AteSession,
  AteTemplateStatus,
} from '@openchoreo/backstage-plugin-common';
import type { StatusType } from '@openchoreo/backstage-design-system';

export type ActorBucket = 'running' | 'suspended' | 'failed' | 'other';
export type ActorFilter = 'all' | ActorBucket;

export interface ActorDisplay {
  label: string;
  status: StatusType;
  bucket: ActorBucket;
}

/** Folds the platform's record and Agent Substrate's actor state into what a person needs to see. */
export function describeActor(session: AteSession): ActorDisplay {
  switch (session.state) {
    case 'Creating':
      return { label: 'Starting', status: 'info', bucket: 'other' };
    case 'Deleting':
      return { label: 'Deleting', status: 'default', bucket: 'other' };
    case 'Failed':
      return { label: 'Failed', status: 'error', bucket: 'failed' };
    case 'Lost':
      return { label: 'Lost', status: 'error', bucket: 'failed' };
    default:
  }
  switch (session.actorState) {
    case 'Running':
      return { label: 'Running', status: 'success', bucket: 'running' };
    case 'Suspended':
      return { label: 'Suspended', status: 'default', bucket: 'suspended' };
    case 'Crashed':
      return { label: 'Crashed', status: 'error', bucket: 'failed' };
    case undefined:
      return { label: 'Unknown', status: 'warning', bucket: 'other' };
    default:
      return { label: session.actorState, status: 'info', bucket: 'other' };
  }
}

export type ActorAction = 'wake' | 'suspend' | 'delete';

/** Returns why the action cannot run on this actor now, or undefined when it can. */
export function actionBlocked(
  action: ActorAction,
  session: AteSession,
): string | undefined {
  const { label, bucket } = describeActor(session);
  if (action === 'delete') {
    return session.state === 'Deleting'
      ? 'This actor is already being deleted'
      : undefined;
  }
  if (action === 'suspend') {
    return bucket === 'running'
      ? undefined
      : `Only a running actor can be suspended. This one is ${label.toLowerCase()}`;
  }
  return bucket === 'suspended'
    ? undefined
    : `Only a suspended actor can be woken. This one is ${label.toLowerCase()}`;
}

export function countActors(
  sessions: AteSession[],
): Record<ActorFilter, number> {
  const counts: Record<ActorFilter, number> = {
    all: sessions.length,
    running: 0,
    suspended: 0,
    failed: 0,
    other: 0,
  };
  for (const session of sessions) {
    counts[describeActor(session).bucket]++;
  }
  return counts;
}

export interface ActorFilters {
  state: ActorFilter;
  /** Matched against the start of the actor's id, or anywhere in it. */
  search: string;
  /** Empty means every revision. */
  revisions: Set<string>;
}

export function filterActors(
  sessions: AteSession[],
  filters: ActorFilters,
): AteSession[] {
  const search = filters.search.trim().toLowerCase();
  return sessions.filter(
    session =>
      (filters.state === 'all' ||
        describeActor(session).bucket === filters.state) &&
      (!search || session.id.toLowerCase().includes(search)) &&
      (filters.revisions.size === 0 || filters.revisions.has(session.revision)),
  );
}

export function describeSleep(
  sleepTrigger: string,
  idleAfterSeconds?: number,
): string {
  if (sleepTrigger !== 'Idle' || !idleAfterSeconds) {
    return 'Not suspended when idle';
  }
  return `Suspended after ${formatDuration(idleAfterSeconds)} idle`;
}

export function formatDuration(seconds: number): string {
  if (seconds % 3600 === 0) {
    return `${seconds / 3600}h`;
  }
  if (seconds % 60 === 0) {
    return `${seconds / 60}m`;
  }
  return `${seconds}s`;
}

export interface TemplateDisplay {
  label: string;
  status: StatusType;
  /** The revision new actors start on, or the one being built when there is none yet. */
  revision?: string;
  message?: string;
}

/** A template is judged by its newest revision, since that is what the last deploy asked for. */
export function describeTemplate(template: AteTemplateStatus): TemplateDisplay {
  const newest = template.revisions[0];
  if (!newest) {
    return { label: 'Pending', status: 'pending' };
  }
  if (newest.state === 'Failed') {
    return {
      label: 'Failed',
      status: 'failed',
      revision: newest.revision,
      message: newest.message,
    };
  }
  if (newest.state === 'Building') {
    return {
      label: 'Building',
      status: 'pending',
      revision: newest.revision,
      message: template.readyRevision
        ? `New actors still start on ${template.readyRevision}`
        : 'No actor can start until the first revision is built',
    };
  }
  return { label: 'Ready', status: 'active', revision: newest.revision };
}
