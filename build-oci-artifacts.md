# Publish OCI artifacts

OCI artifacts for this plugin are published to [quay.io/flightctl/flightctl-aap-portal-plugin](https://quay.io/repository/flightctl/flightctl-aap-portal-plugin)
by the `.github/workflows/publish.yaml` workflow. The artifact is a single OCI image that contains
both dynamic plugins; it is not runnable, it is consumed by the RHDH/AAP Portal dynamic-plugins installer.

## What the workflow does

On every push to `main` and on every `v*` tag:

1. Computes the image tags: tags push publishes the tag without the leading `v` (`v0.1.0-alpha.0`
   publishes `0.1.0-alpha.0`); pushes to `main` publish `latest`, `latest-<full-sha>`, and a
   `git describe`-based version (falling back to `<package-version>-<short-sha>` before the first tag).
2. Installs the repo toolchain (`corepack`, Node 22, `yarn install --immutable`).
3. Builds and pushes the image with `rhdh-cli plugin package --container-tool docker`. The CLI exports
   both plugins (`yarn export-dynamic`), packs each `dist-dynamic` into the image, writes `index.json`
   and the `io.backstage.dynamic-packages` annotation, and builds a `FROM scratch` image. Labels
   matching the flightctl convention (`org.flightctl.flightctl-aap-portal-plugin.github.*`) are added.
4. Verifies the pushed image with `docker buildx imagetools inspect`.

The workflow does not publish to npm and does not run a runtime smoke test; validating the plugin in a
target AAP Portal is manual.

## Build a local OCI image offline

The root `Containerfile` pins the public `registry.access.redhat.com/ubi9/nodejs-22`
builder by digest. The builder supplies Node 22, npm, Python, make and GCC. The
build uses the checked-in Yarn release and runs the same TypeScript build and
RHDH CLI export as the workflow. The final scratch image has a single payload
layer with `index.json` and both staged packages at its root.

Use [Hermeto's Yarn prefetch](https://github.com/hermetoproject/hermeto/blob/main/docs/yarn.md)
from a clean checkout with no local dependency cache or build outputs. The
prefetch and base image pull run before the network-isolated build.

```sh
work=$(mktemp -d)
builder=$(awk 'NR == 1 {print $2}' Containerfile)
podman pull --platform linux/amd64 "$builder"
hermeto fetch-deps --source . --output "$work/prefetch" yarn
hermeto generate-env "$work/prefetch" --for-output-dir /prefetch \
  --output "$work/prefetch/prefetch.env"
podman build --format oci --platform linux/amd64 --pull=never --no-cache \
  --network=none --volume "$work/prefetch:/prefetch:ro,Z" \
  --tag localhost/flightctl-aap-portal-plugin:offline -f Containerfile .
podman save --format oci-archive --output "$work/flightctl-aap-portal-plugin.oci.tar" \
  localhost/flightctl-aap-portal-plugin:offline
```

The build checks both entries in `index.json` and their staged payloads. Use
the explicit `!<plugin-id>` references below. The RHDH installer extracts the
named directory from the first image layer. It uses the
`io.backstage.dynamic-packages` annotation to discover paths when an OCI
reference omits the suffix.

The backend export creates local `file:` dependencies for its embedded
packages. The CLI's second Yarn install uses a writable copy of the prefetched
cache for those archives.

The image's `name` label defaults to `rhem/flightctl-aap-portal-plugin` (the
Red Hat Edge Manager downstream delivery repository, enforced by the managed
pipeline's `check-labels` task). Set the `IMAGE_NAME` build argument to the
destination's `namespace/repository` when building for a different delivery
repository.

To reproduce the demo image metadata locally, pass its `IMAGE_COMPONENT`,
`CPE`, `IMAGE_RELEASE`, and `PLUGIN_VERSION` build arguments. The demo uses the
source commit for `IMAGE_RELEASE`. When supplied, `PLUGIN_VERSION` must match
both exported packages.

## Required secrets

- `QUAY_FLIGHTCTL_INFRA_ROBOT_USERNAME`
- `QUAY_FLIGHTCTL_INFRA_ROBOT_PASSWORD`

Both are shared flightctl org robot credentials with push access to the `quay.io/flightctl` namespace;
the `flightctl-aap-portal-plugin` repository must exist and be public before the first publish.

## Release process

1. Bump the version in all three packages (`plugins/flightctl-aap-portal-plugin{,-backend,-common}/package.json`).
2. Update `COMPATIBILITY.md` for the new version.
3. Merge to `main` (publishes `latest`, `latest-<sha>` and the describe version).
4. Tag the release commit: `git tag v<version> && git push origin v<version>` (publishes `<version>`).

## Enabling the plugin

See [QUICKSTART.md](QUICKSTART.md) for the minimal end-to-end setup (install,
configure, RBAC, sidebar, deployment readiness). In short: reference the same image
twice in the host's `dynamic-plugins.yaml`, once per package, and enable both:

```yaml
plugins:
- package: oci://quay.io/flightctl/flightctl-aap-portal-plugin:<tag>!internal-backstage-plugin-flightctl-aap-portal-plugin
    enabled: true
- package: oci://quay.io/flightctl/flightctl-aap-portal-plugin:<tag>!internal-backstage-plugin-flightctl-aap-portal-plugin-backend
    enabled: true
```

`dynamic-plugins.yaml` only installs and enables the plugins; set
`flightctlAapPortalPlugin.*` in the host's app-config (the same file(s) that
hold the `portal.*` config). `api.baseUrl` is required over HTTPS; without it
the backend returns 500 and reports `DEGRADED` health. `ui.baseUrl`,
`brandName`, and `skipTlsVerify` are optional. The full key list, RBAC
policy, and sidebar navigation are covered in the quickstart and in
[plugins/flightctl-aap-portal-plugin/README.md](plugins/flightctl-aap-portal-plugin/README.md).

The common package is embedded in both dynamic plugins and is not published separately; the backend also
embeds `@ansible/portal-plugin-node` and `@ansible/portal-extension-common`. The frontend keeps
`@ansible/aap-app-auth` and `@ansible/portal-extension-api` as host-provided peer dependencies, so the
artifact is only valid inside the AAP Portal runtime.

`supported-versions` in the exported package metadata is taken from `backstage.json` (currently
`1.54.9`); the target AAP Portal's RHDH version should match. Check `COMPATIBILITY.md` before deploying.

