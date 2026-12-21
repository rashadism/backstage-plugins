import { LoggerService } from '@backstage/backend-plugin-api';
import {
  NotImplementedError,
  ServiceUnavailableError,
} from '@backstage/errors';
import {
  createOpenChoreoApiClient,
  assertApiResponse,
  extractErrorMessage,
  fetchAllPages,
  type OpenChoreoComponents,
} from '@openchoreo/openchoreo-client-node';
import type {
  AteSession,
  AteSessionList,
  AteTemplateStatus,
  AteProjectTemplate,
  AteProjectWorkerPools,
} from '@openchoreo/backstage-plugin-common';

type AteSessionPage = OpenChoreoComponents['schemas']['AteSessionList'];

const SESSION_PAGE_SIZE = 100;
const MAX_SESSION_PAGES = 5;
const ATE_WORKLOAD_PREFIX = 'ate/';

interface BindingRef {
  namespaceName: string;
  releaseBindingName: string;
}

// 429, 501 and 504 carry a reason the user can act on, which the shared assert turns into a plain 500.
function assertAteResponse<T>(
  result: { data?: T; error?: unknown; response: Response },
  context: string,
): asserts result is { data: T; error: undefined; response: Response } {
  const message = extractErrorMessage(result.error) ?? `Failed to ${context}`;
  switch (result.response.status) {
    case 501:
      throw new NotImplementedError(message);
    case 429:
    case 503:
    case 504:
      throw new ServiceUnavailableError(message);
    default:
      assertApiResponse(result, context);
  }
}

export class AteInfoService {
  constructor(
    private readonly logger: LoggerService,
    private readonly baseUrl: string,
  ) {}

  private client(token?: string) {
    return createOpenChoreoApiClient({
      baseUrl: this.baseUrl,
      token,
      logger: this.logger,
    });
  }

  async fetchTemplate(
    ref: BindingRef,
    token?: string,
  ): Promise<AteTemplateStatus> {
    const result = await this.client(token).GET(
      '/api/v1alpha1/namespaces/{namespaceName}/releasebindings/{releaseBindingName}/atetemplate',
      { params: { path: ref } },
    );
    assertAteResponse(result, 'fetch the actor template');
    return result.data;
  }

  async fetchSessions(
    ref: BindingRef,
    token?: string,
  ): Promise<AteSessionList> {
    const client = this.client(token);
    const items: AteSession[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < MAX_SESSION_PAGES; page++) {
      const result = await client.GET(
        '/api/v1alpha1/namespaces/{namespaceName}/releasebindings/{releaseBindingName}/sessions',
        {
          params: {
            path: ref,
            query: { limit: SESSION_PAGE_SIZE, cursor },
          },
        },
      );
      assertAteResponse(result, 'list sessions');
      const data: AteSessionPage = result.data;
      items.push(...data.items);
      cursor = data.pagination?.nextCursor;
      if (!cursor) {
        return { items, truncated: false };
      }
    }
    return { items, truncated: true };
  }

  async suspendSession(
    ref: BindingRef,
    sessionId: string,
    token?: string,
  ): Promise<AteSession> {
    const result = await this.client(token).POST(
      '/api/v1alpha1/namespaces/{namespaceName}/releasebindings/{releaseBindingName}/sessions/{sessionId}/suspend',
      { params: { path: { ...ref, sessionId } } },
    );
    assertAteResponse(result, 'suspend the session');
    return result.data;
  }

  async wakeSession(
    ref: BindingRef,
    sessionId: string,
    token?: string,
  ): Promise<AteSession> {
    const result = await this.client(token).POST(
      '/api/v1alpha1/namespaces/{namespaceName}/releasebindings/{releaseBindingName}/sessions/{sessionId}/wake',
      { params: { path: { ...ref, sessionId } } },
    );
    assertAteResponse(result, 'wake the session');
    return result.data;
  }

  async deleteSession(
    ref: BindingRef,
    sessionId: string,
    token?: string,
  ): Promise<void> {
    const { error, response } = await this.client(token).DELETE(
      '/api/v1alpha1/namespaces/{namespaceName}/releasebindings/{releaseBindingName}/sessions/{sessionId}',
      { params: { path: { ...ref, sessionId } } },
    );
    assertAteResponse({ data: {}, error, response }, 'delete the session');
  }

  /** One row per ate component and environment of a project, with the template's state where it can be read. */
  async fetchProjectTemplates(
    request: { namespaceName: string; projectName: string },
    token?: string,
  ): Promise<AteProjectTemplate[]> {
    const { namespaceName, projectName } = request;
    const client = this.client(token);

    const components = await fetchAllPages(cursor =>
      client
        .GET('/api/v1/namespaces/{namespaceName}/components', {
          params: {
            path: { namespaceName },
            query: { project: projectName, limit: 100, cursor },
          },
        })
        .then(res => {
          assertApiResponse(res, 'fetch components');
          return res.data;
        }),
    );
    const agents = components.filter(c =>
      c.spec?.componentType?.name?.startsWith(ATE_WORKLOAD_PREFIX),
    );

    const rows = await Promise.all(
      agents.map(async component => {
        const componentName = component.metadata?.name ?? '';
        const bindings = await fetchAllPages(cursor =>
          client
            .GET('/api/v1/namespaces/{namespaceName}/releasebindings', {
              params: {
                path: { namespaceName },
                query: { component: componentName, limit: 100, cursor },
              },
            })
            .then(res => {
              assertApiResponse(res, 'fetch release bindings');
              return res.data;
            }),
        );
        return Promise.all(
          bindings.map(async (binding): Promise<AteProjectTemplate> => {
            const row: AteProjectTemplate = {
              componentName,
              componentType: component.spec?.componentType?.name ?? '',
              environment: binding.spec?.environment ?? '',
              releaseBindingName: binding.metadata?.name ?? '',
            };
            try {
              row.template = await this.fetchTemplate(
                { namespaceName, releaseBindingName: row.releaseBindingName },
                token,
              );
            } catch (error) {
              row.error =
                error instanceof Error ? error.message : String(error);
            }
            return row;
          }),
        );
      }),
    );
    return rows.flat();
  }

  /** One row per environment the project is deployed to, with its worker pools where they can be read. */
  async fetchProjectWorkerPools(
    request: { namespaceName: string; projectName: string },
    token?: string,
  ): Promise<AteProjectWorkerPools[]> {
    const { namespaceName, projectName } = request;
    const client = this.client(token);

    const bindings = await fetchAllPages(cursor =>
      client
        .GET('/api/v1/namespaces/{namespaceName}/projectreleasebindings', {
          params: {
            path: { namespaceName },
            query: { project: projectName, limit: 100, cursor },
          },
        })
        .then(res => {
          assertApiResponse(res, 'fetch project release bindings');
          return res.data;
        }),
    );
    return Promise.all(
      bindings.map(async (binding): Promise<AteProjectWorkerPools> => {
        const row: AteProjectWorkerPools = {
          environment: binding.spec?.environment ?? '',
          projectReleaseBindingName: binding.metadata?.name ?? '',
        };
        try {
          const result = await client.GET(
            '/api/v1alpha1/namespaces/{namespaceName}/projectreleasebindings/{projectReleaseBindingName}/ateworkerpools',
            {
              params: {
                path: {
                  namespaceName,
                  projectReleaseBindingName: row.projectReleaseBindingName,
                },
              },
            },
          );
          assertAteResponse(result, 'fetch the worker pools');
          row.pools = result.data.items;
        } catch (error) {
          row.error = error instanceof Error ? error.message : String(error);
        }
        return row;
      }),
    );
  }
}
