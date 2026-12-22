FROM registry.access.redhat.com/ubi9/nodejs-22@sha256:f2159b2f3ffb466334fdba22767046cb407fb92efd8f7b6beb31d2076302ad70 AS builder

WORKDIR /opt/app-root/src
COPY --chown=1001:0 package.json yarn.lock .yarnrc.yml backstage.json tsconfig.json app-config.yaml ./
COPY --chown=1001:0 .yarn/ .yarn/
COPY --chown=1001:0 plugins/ plugins/
COPY --chown=1001:0 scripts/check-oci-export.cjs scripts/

RUN --network=none set -eu; \
    . /prefetch/prefetch.env; \
    export YARN_ENABLE_NETWORK=0 npm_config_offline=true; \
    mkdir -p /tmp/flightctl-bin; \
    printf '%s\n' '#!/bin/sh' 'exec node /opt/app-root/src/.yarn/releases/yarn-4.13.0.cjs "$@"' > /tmp/flightctl-bin/yarn; \
    chmod +x /tmp/flightctl-bin/yarn; \
    export PATH="/tmp/flightctl-bin:$PATH"; \
    yarn install --immutable; \
    yarn tsc; \
    mkdir -p /tmp/flightctl-yarn; \
    cp -R "$YARN_GLOBAL_FOLDER"/. /tmp/flightctl-yarn/; \
    YARN_GLOBAL_FOLDER=/tmp/flightctl-yarn yarn rhdh-cli plugin package --export-to /tmp/flightctl-oci; \
    node scripts/check-oci-export.cjs /tmp/flightctl-oci

FROM scratch
ARG IMAGE_NAME=flightctl/flightctl-aap-portal-plugin
LABEL name="${IMAGE_NAME}"
COPY --from=builder /tmp/flightctl-oci/ /
