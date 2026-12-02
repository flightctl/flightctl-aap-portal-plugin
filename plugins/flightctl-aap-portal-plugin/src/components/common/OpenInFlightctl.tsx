import { ButtonLink, MenuItem } from '@backstage/ui';
import { RiExternalLinkLine } from '@remixicon/react';
import { ResourceKind } from '@internal/backstage-plugin-flightctl-aap-portal-plugin-common';

import { useFlightCtlAapPortalConfig } from '../../hooks/useFlightctlAapPortalPluginConfig';

type FlightctlLinkResource = {
  // Only fleet links currently get a resource-specific URL.
  kind: ResourceKind;
  id: string;
};

// An empty object represents a plain "Open in <brandName>" link.
export type FlightctlLink =
  | {
      text?: string;
      resource?: FlightctlLinkResource;
    }
  | {};

type FlightctlLinkProps = {
  variant?: 'button' | 'menuItem';
  linkTo: FlightctlLink;
  className?: string;
};

export const getFlightctlResourceUrl = (
  uiBaseUrl: string,
  resource: FlightctlLinkResource,
) => {
  switch (resource.kind) {
    case ResourceKind.FLEET:
      return new URL(
        `/devicemanagement/fleets/${resource.id}`,
        uiBaseUrl,
      ).toString();
    default:
      return uiBaseUrl;
  }
};

const OpenInFlightctl = ({
  variant = 'button',
  linkTo,
  className,
}: FlightctlLinkProps) => {
  const { brandName, uiBaseUrl } = useFlightCtlAapPortalConfig();
  if (!uiBaseUrl) {
    return null;
  }

  const label = 'text' in linkTo ? linkTo.text : `Open in ${brandName}`;
  const resource = 'resource' in linkTo ? linkTo.resource : undefined;
  const href = resource
    ? getFlightctlResourceUrl(uiBaseUrl, resource)
    : uiBaseUrl;

  if (variant === 'menuItem') {
    return (
      <MenuItem
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
      >
        {label}
      </MenuItem>
    );
  }
  return (
    <ButtonLink
      variant="secondary"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      iconEnd={<RiExternalLinkLine aria-hidden />}
    >
      {label}
    </ButtonLink>
  );
};

export default OpenInFlightctl;
