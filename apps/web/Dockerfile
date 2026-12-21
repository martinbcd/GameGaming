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
