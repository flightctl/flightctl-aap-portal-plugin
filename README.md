# Flightctl AAP Portal plugin

Backstage plugin for the Ansible Automation Portal, providing fleet and device management capabilities via flightctl.

- `plugins/flightctl-aap-portal-plugin` — frontend, plugin id `flightctl-aap-portal-plugin`, Fleet routes `/edge-management/fleets` and `/edge-management/fleets/:fleetName`
- `plugins/flightctl-aap-portal-plugin-backend` — backend, registers the `flightctl-aap-portal-plugin.fleet.update` operation
- `plugins/flightctl-aap-portal-plugin-common` — shared types and the operation descriptor

There is no local app. `yarn start` inside `plugins/flightctl-aap-portal-plugin` runs the plugin
dev server (frontend only; it needs a host backend for `/api/flightctl-aap-portal-plugin`).

From the root:

```sh
yarn tsc
yarn test
yarn workspace @internal/backstage-plugin-flightctl-aap-portal-plugin export-dynamic --clean
yarn workspace @internal/backstage-plugin-flightctl-aap-portal-plugin-backend export-dynamic --clean
```

Host config now lives under `flightctlAapPortalPlugin`: `enabled`, `brandName`, `api.baseUrl`, `api.skipTlsVerify`, and
optional `ui.baseUrl`.
The AAP SDK dependencies use the published `@ansible` preview packages at
`0.1.0-alpha.1` (source revision
[`8c48ced`](https://github.com/ansible/ansible-backstage-plugins/commit/8c48ced9fcdc31ccce9f270200596f4f83410357)).
