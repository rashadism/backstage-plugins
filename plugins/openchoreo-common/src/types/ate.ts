/** Who started a session: a component of the project, or the agent of another session. */
export interface AteSessionCreator {
  kind: 'Component' | 'Session' | 'Pod';
  /** The component's UID, the other session's id, or a pod's namespace and name. */
  id: string;
  /** The component's name. Absent when the component no longer exists. */
  name?: string;
}

/** One session of a component that runs on Agent Substrate. Each session has its own actor. */
export interface AteSession {
  id: string;
  /** Creating, Ready, Failed, Deleting or Lost. */
  state: string;
  /** Running, Suspended and so on, as Agent Substrate reports it. Absent unless the session is Ready. */
  actorState?: string;
  revision: string;
  message?: string;
  creator?: AteSessionCreator;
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

/** What a worker can hold, or what the actors placed on it take up. */
export interface AteWorkerResources {
  actors: number;
  cpuMillicores: number;
  memoryBytes: number;
}

export interface AteWorker {
  name: string;
  /** active, draining or unavailable. Only an active worker takes new actors. */
  state: string;
  pod: string;
  node: string;
  createdAt: string;
  capacity: AteWorkerResources;
  allocated: AteWorkerResources;
}

export interface AteWorkerPool {
  name: string;
  namespace: string;
  /** How many workers the pool is set to run. */
  replicas: number;
  workers: AteWorker[];
}

/** The worker pools of a project in one environment. */
export interface AteProjectWorkerPools {
  environment: string;
  projectReleaseBindingName: string;
  pools?: AteWorkerPool[];
  /** Why the pools could not be read. */
  error?: string;
}
