# syntax=docker/dockerfile:1
# One Dockerfile for the BFF and every Node microservice.
#   docker build -f docker/node-service.Dockerfile --build-arg WORKSPACE_PATH=apps/bff .
# Renovate keeps the base image versions and digests up to date.

ARG NODE_VERSION=26.15.1

FROM node:${NODE_VERSION}-trixie-slim AS build
ARG WORKSPACE_PATH
ARG PNPM_VERSION=12.30.1
ENV LEFTHOOK=0 \
    CI=true
WORKDIR /repo
RUN npm install --global --no-fund --no-audit "pnpm@${PNPM_VERSION}"

# Dependencies first, for layer caching
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm fetch

COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --offline \
 && pnpm exec tsc -b "${WORKSPACE_PATH}" \
 && pnpm --filter "./${WORKSPACE_PATH}" deploy --prod --offline /out

# Distroless: no shell, no package manager, non-root user (uid 65532)
FROM gcr.io/distroless/nodejs26-debian13:nonroot AS runtime
ARG TRAMUDA_VERSION=0.0.0-dev
ENV NODE_ENV=production \
    TRAMUDA_VERSION=${TRAMUDA_VERSION}
WORKDIR /app
COPY --from=build --chown=65532:65532 /out/package.json ./package.json
COPY --from=build --chown=65532:65532 /out/node_modules ./node_modules
COPY --from=build --chown=65532:65532 /out/dist ./dist
USER 65532:65532
EXPOSE 3000
CMD ["dist/main.js"]
