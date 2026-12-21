import { useMemo } from 'react';
import { discoveryApiRef, useApi } from '@backstage/core-plugin-api';
import { ResponseError } from '@backstage/errors';
import { openChoreoFetchApiRef } from '@openchoreo/backstage-plugin-react';
import type {
  AteProjectTemplate,
  AteProjectWorkerPools,
  AteSession,
  AteSessionList,
  AteTemplateStatus,
} from '@openchoreo/backstage-plugin-common';

export interface BindingRef {
  namespaceName: string;
  releaseBindingName: string;
}

export interface AteApi {
  fetchTemplate(ref: BindingRef): Promise<AteTemplateStatus>;
  fetchSessions(ref: BindingRef): Promise<AteSessionList>;
  fetchProjectTemplates(
    namespaceName: string,
    projectName: string,
  ): Promise<AteProjectTemplate[]>;
  fetchProjectWorkerPools(
    namespaceName: string,
    projectName: string,
  ): Promise<AteProjectWorkerPools[]>;
  suspend(ref: BindingRef, sessionId: string): Promise<AteSession>;
  wake(ref: BindingRef, sessionId: string): Promise<AteSession>;
  remove(ref: BindingRef, sessionId: string): Promise<void>;
}

export function useAteApi(): AteApi {
  const discovery = useApi(discoveryApiRef);
  const fetchApi = useApi(openChoreoFetchApiRef);

  return useMemo(() => {
    const call = async <T>(
      path: string,
      options: {
        method?: string;
        params?: Record<string, string>;
        body?: unknown;
      } = {},
    ): Promise<T> => {
      const url = new URL(`${await discovery.getBaseUrl('openchoreo')}${path}`);
      if (options.params) {
        url.search = new URLSearchParams(options.params).toString();
      }
      const response = await fetchApi.fetch(url.toString(), {
        method: options.method ?? 'GET',
        headers: options.body
          ? { 'Content-Type': 'application/json' }
          : undefined,
        body: options.body ? JSON.stringify(options.body) : undefined,
      });
      if (!response.ok) {
        throw await ResponseError.fromResponse(response);
      }
      return response.status === 204 ? (undefined as T) : response.json();
    };

    return {
      fetchTemplate: ref => call('/ate/template', { params: { ...ref } }),
      fetchSessions: ref => call('/ate/sessions', { params: { ...ref } }),
      fetchProjectTemplates: async (namespaceName, projectName) =>
        (
          await call<{ items: AteProjectTemplate[] }>(
            '/ate/project-templates',
            {
              params: { namespaceName, projectName },
            },
          )
        ).items,
      fetchProjectWorkerPools: async (namespaceName, projectName) =>
        (
          await call<{ items: AteProjectWorkerPools[] }>(
            '/ate/project-worker-pools',
            { params: { namespaceName, projectName } },
          )
        ).items,
      suspend: (ref, sessionId) =>
        call('/ate/sessions/suspend', {
          method: 'POST',
          body: { ...ref, sessionId },
        }),
      wake: (ref, sessionId) =>
        call('/ate/sessions/wake', {
          method: 'POST',
          body: { ...ref, sessionId },
        }),
      remove: (ref, sessionId) =>
        call('/ate/sessions', {
          method: 'DELETE',
          body: { ...ref, sessionId },
        }),
    };
  }, [discovery, fetchApi]);
}
