/** One session of a component that runs on Agent Substrate. Each session has its own actor. */
export interface AteSession {
  id: string;
  /** Creating, Ready, Failed, Deleting or Lost. */
  state: string;
  /** Running, Suspended and so on, as Agent Substrate reports it. Absent unless the session is Ready. */
  actorState?: string;
  revision: string;
  message?: string;
  createdAt: string;
  lastActivity: string;
}

export interface AteSessionList {
  items: AteSession[];
  /** True when there are more sessions than the portal reads. */
  truncated: boolean;
}

export interface AteSessionCounts {
  total: number;
  awake: number;
  suspended: number;
  failed: number;
}

export interface AteTemplateRevision {
  revision: string;
  /** Building, Ready or Failed. */
  state: string;
  message?: string;
  createdAt: string;
  sleepTrigger: string;
  idleAfterSeconds?: number;
  sessions: AteSessionCounts;
}

export interface AteTemplateStatus {
  name: string;
  namespace: string;
  readyRevision?: string;
  revisions: AteTemplateRevision[];
}

/** An ate component in one environment of a project. */
export interface AteProjectTemplate {
  componentName: string;
  componentType: string;
  environment: string;
  releaseBindingName: string;
  template?: AteTemplateStatus;
  /** Why the template could not be read. */
  error?: string;
}
