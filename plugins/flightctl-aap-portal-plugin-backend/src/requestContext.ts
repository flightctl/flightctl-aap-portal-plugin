import type { PortalContext } from '@ansible/portal-plugin-node';
import { AuthenticationError, NotAllowedError } from '@backstage/errors';

export function readAapToken(req: {
  header(name: string): string | undefined;
}): string {
  const value = req.header('x-rhaap-access-token')?.trim();
  if (!value) {
    throw new AuthenticationError(
      'Please ensure you are signed in to the Ansible Automation Portal.',
    );
  }
  return value;
}

export function requirePortalContext(req: {
  portalContext?: PortalContext;
  portalContextError?: unknown;
}): PortalContext & { organizationIds: readonly string[] } {
  const context = req.portalContext;
  if (!context) {
    // The middleware drops the context when identity or organization resolution
    // fails; rethrow that reason so routes report the real cause.
    if (req.portalContextError instanceof NotAllowedError) {
      throw req.portalContextError;
    }
    throw new AuthenticationError('Sign in to Portal first.');
  }
  let organizationIds: readonly string[];
  if (context.organizationIds?.length) {
    organizationIds = context.organizationIds;
  } else if (context.organizationId) {
    organizationIds = [context.organizationId];
  } else {
    organizationIds = [];
  }
  if (!organizationIds.length) {
    throw new NotAllowedError('This user has no Portal organization.');
  }
  return { ...context, organizationIds };
}
