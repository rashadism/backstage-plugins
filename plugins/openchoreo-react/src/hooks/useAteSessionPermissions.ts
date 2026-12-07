import { useEntity } from '@backstage/plugin-catalog-react';
import { stringifyEntityRef } from '@backstage/catalog-model';
import {
  openchoreoAteSessionDeletePermission,
  openchoreoAteSessionUpdatePermission,
} from '@openchoreo/backstage-plugin-common';
import { useEnvScopedPermission } from './useEnvScopedPermission';

export interface UseAteSessionPermissionsResult {
  /** Suspend and wake. */
  canUpdate: boolean;
  canDelete: boolean;
  loading: boolean;
}

/**
 * Checks `atesession:update` and `atesession:delete` on the current component, in one
 * environment when given. Must be used within an EntityProvider context.
 */
export const useAteSessionPermissions = (
  environment?: string,
): UseAteSessionPermissionsResult => {
  const { entity } = useEntity();
  const resourceRef = stringifyEntityRef(entity);
  const update = useEnvScopedPermission({
    permission: openchoreoAteSessionUpdatePermission,
    resourceRef,
    environment,
  });
  const remove = useEnvScopedPermission({
    permission: openchoreoAteSessionDeletePermission,
    resourceRef,
    environment,
  });
  return {
    canUpdate: update.allowed,
    canDelete: remove.allowed,
    loading: update.loading || remove.loading,
  };
};
