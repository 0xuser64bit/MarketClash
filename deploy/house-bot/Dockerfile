# The Market Clash house bot (ADR 0012). Build from the repository root:
#   docker compose -f deploy/house-bot/compose.yaml up -d --build
FROM node:26-bookworm-slim

# pnpm is pinned by package.json "packageManager"; Node 26 no longer ships corepack.
RUN npm install --global pnpm@12.29.0 && npm cache clean --force

WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Dev dependencies are needed too: the bot runs TypeScript through tsx.
RUN pnpm install --frozen-lockfile --ignore-scripts

COPY tsconfig.json ./
COPY src ./src
COPY scripts/house-bot.ts ./scripts/house-bot.ts

ENV NODE_ENV=production \
    HOME=/tmp \
    HOUSE_BOT_KEYPAIR=/state/keys/house-bot.json \
    HOUSE_BOT_DATA=/state/data

CMD ["node_modules/.bin/tsx", "scripts/house-bot.ts"]
