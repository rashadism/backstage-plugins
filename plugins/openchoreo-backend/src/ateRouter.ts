import { InputError } from '@backstage/errors';
import express from 'express';
import Router from 'express-promise-router';
import {
  OpenChoreoTokenService,
  createUserTokenMiddleware,
  getUserTokenFromRequest,
  createRequireAuthMiddleware,
} from '@openchoreo/openchoreo-auth';
import { AteInfoService } from './services/AteService/AteInfoService';

const RESOURCE_NAME = /^[a-z0-9]([-a-z0-9.]{0,251}[a-z0-9])?$/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function resourceName(source: Record<string, unknown>, key: string) {
  const value = source[key];
  if (typeof value !== 'string' || !RESOURCE_NAME.test(value)) {
    throw new InputError(`${key} must be a resource name`);
  }
  return value;
}

function bindingRef(source: Record<string, unknown>) {
  return {
    namespaceName: resourceName(source, 'namespaceName'),
    releaseBindingName: resourceName(source, 'releaseBindingName'),
  };
}

function sessionId(source: Record<string, unknown>) {
  if (typeof source.sessionId !== 'string' || !UUID.test(source.sessionId)) {
    throw new InputError('sessionId must be a UUID');
  }
  return source.sessionId;
}

/** Routes for components that run on Agent Substrate. */
export function createAteRouter(options: {
  ateInfoService: AteInfoService;
  tokenService: OpenChoreoTokenService;
  authEnabled: boolean;
}): express.Router {
  const { ateInfoService, tokenService, authEnabled } = options;
  const router = Router();
  router.use(express.json());
  router.use(createUserTokenMiddleware(tokenService));
  const requireAuth = createRequireAuthMiddleware(tokenService, authEnabled);

  router.get('/ate/template', async (req, res) => {
    res.json(
      await ateInfoService.fetchTemplate(
        bindingRef(req.query),
        getUserTokenFromRequest(req),
      ),
    );
  });

  router.get('/ate/project-templates', async (req, res) => {
    res.json({
      items: await ateInfoService.fetchProjectTemplates(
        {
          namespaceName: resourceName(req.query, 'namespaceName'),
          projectName: resourceName(req.query, 'projectName'),
        },
        getUserTokenFromRequest(req),
      ),
    });
  });

  router.get('/ate/project-worker-pools', async (req, res) => {
    res.json({
      items: await ateInfoService.fetchProjectWorkerPools(
        {
          namespaceName: resourceName(req.query, 'namespaceName'),
          projectName: resourceName(req.query, 'projectName'),
        },
        getUserTokenFromRequest(req),
      ),
    });
  });

  router.get('/ate/sessions', async (req, res) => {
    res.json(
      await ateInfoService.fetchSessions(
        bindingRef(req.query),
        getUserTokenFromRequest(req),
      ),
    );
  });

  router.post('/ate/sessions/suspend', requireAuth, async (req, res) => {
    res.json(
      await ateInfoService.suspendSession(
        bindingRef(req.body),
        sessionId(req.body),
        getUserTokenFromRequest(req),
      ),
    );
  });

  router.post('/ate/sessions/wake', requireAuth, async (req, res) => {
    res.json(
      await ateInfoService.wakeSession(
        bindingRef(req.body),
        sessionId(req.body),
        getUserTokenFromRequest(req),
      ),
    );
  });

  router.delete('/ate/sessions', requireAuth, async (req, res) => {
    await ateInfoService.deleteSession(
      bindingRef(req.body),
      sessionId(req.body),
      getUserTokenFromRequest(req),
    );
    res.status(204).end();
  });

  return router;
}
