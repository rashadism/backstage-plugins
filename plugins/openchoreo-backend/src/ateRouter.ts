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

function bindingRef(source: Record<string, unknown>) {
  const { namespaceName, releaseBindingName } = source;
  if (
    typeof namespaceName !== 'string' ||
    typeof releaseBindingName !== 'string' ||
    !namespaceName ||
    !releaseBindingName
  ) {
    throw new InputError('namespaceName and releaseBindingName are required');
  }
  return { namespaceName, releaseBindingName };
}

function sessionId(source: Record<string, unknown>) {
  if (typeof source.sessionId !== 'string' || !source.sessionId) {
    throw new InputError('sessionId is required');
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
    const { namespaceName, projectName } = req.query;
    if (typeof namespaceName !== 'string' || typeof projectName !== 'string') {
      throw new InputError('namespaceName and projectName are required');
    }
    res.json({
      items: await ateInfoService.fetchProjectTemplates(
        { namespaceName, projectName },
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
