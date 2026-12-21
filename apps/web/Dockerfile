FROM haxe:4.3.7-bookworm AS client
# node runs the basisu KTX2 encoder (WASI build); same pinned image as the web stages
COPY --from=node:26-bookworm-slim /usr/local/bin/node /usr/local/bin/node
# libraries first, in their own layer, so editing client sources does not re-download them
WORKDIR /repo/apps/client
COPY apps/client/install-libs.sh ./
RUN bash install-libs.sh
WORKDIR /repo
COPY packages/slot-engine/specs/ packages/slot-engine/specs/
COPY apps/client/ apps/client/
WORKDIR /repo/apps/client
RUN haxe test.hxml && bash package.sh

FROM node:26-bookworm-slim AS deps
WORKDIR /repo
RUN npm install --global corepack@0.36.0 && corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/slot-engine/package.json packages/slot-engine/
RUN pnpm install --frozen-lockfile
COPY packages/ packages/
RUN pnpm run build:packages

FROM deps AS build
COPY apps/web/ apps/web/
COPY --from=client /repo/apps/web/public/games apps/web/public/games
COPY --from=client /repo/apps/web/public/launcher apps/web/public/launcher
WORKDIR /repo/apps/web
RUN pnpm build

FROM build AS gate
WORKDIR /repo
RUN pnpm run check && pnpm run lint && pnpm run typecheck && pnpm run test

FROM node:26-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY --from=build --chown=node:node /repo/apps/web/.output ./.output
USER node
EXPOSE 8080
CMD ["node", ".output/server/index.mjs"]
