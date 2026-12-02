# Flightctl Ansible Automation Portal plugin

This plugin adds fleet management pages to the Ansible Automation Portal for
Flightctl edge assets.

## What users can do

- Browse fleets and review device status summaries.
- Open fleet details to inspect devices, events, operating systems, and apps.
- Set a fleet's operating system target from the software catalog, when they
  have permission to update fleets.
- Open a fleet in the configured Flightctl UI for app, maintenance-window, and
  other device management.
- Switch Flightctl organizations when they have access to more than one.

The fleet pages are available at `/edge-management/fleets`. Opening
`/edge-management` redirects to the fleet list.

## Portal operator setup

Configure the plugin in the host Portal application's configuration:

```yaml
flightctlAapPortalPlugin:
  enabled: true
  brandName: Flight Control
  api:
    baseUrl: https://api.flightctl.example.com
    skipTlsVerify: false
  ui:
    baseUrl: https://ui.flightctl.example.com
```

`enabled` defaults to `true`. `brandName` defaults to `Flight Control` and
controls the name shown in the plugin's messages and links.

`api.baseUrl` is required and must point to the HTTPS Flightctl API. `ui.baseUrl`
is optional; when configured, the plugin shows links to the Flightctl UI.
`api.skipTlsVerify` defaults to `false`. Enable it only when a non-production
Flightctl endpoint uses a self-signed certificate.

## Fleet update authorization

The backend registers the host permission
`flightctl-aap-portal-plugin.fleet.update` (action `update`) and requires the
host permission policy to allow it before submitting a fleet OS update. In an
RHDH host using RBAC, enable the permission backend if it is not already enabled
and add an allow rule to the configured policy CSV:

```yaml
permission:
  enabled: true
  rbac:
    policies-csv-file: ./rbac/rbac-policy.csv
```

```csv
p, role:default/fleet-updaters, flightctl-aap-portal-plugin.fleet.update, update, allow
g, group:default/fleet-operators, role:default/fleet-updaters
```

Merge the YAML into the host's existing configuration and policy file, and
replace the example role and group with the entities used by your deployment.
Users also need the Flightctl `fleets.patch` permission in the selected
organization; the host permission and Flightctl permission are separate checks.

## Sidebar navigation

The Portal sidebar is configured by the host. Add this page to the existing
`portal.navigation.items` list to show an Edge fleets link:

```yaml
portal:
  navigation:
    items:
      - id: edge-fleets
        page: page:flightctl-aap-portal-plugin/fleets
        title: Edge fleets
```

Merge this item into the deployment's existing list. The `Edge` item declared
by `AppProfileMenuItemBlueprint` appears in the account menu; it does not add a
sidebar item.
