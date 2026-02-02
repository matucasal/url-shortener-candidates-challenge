FROM node:20-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.20.0 --activate
WORKDIR /app

FROM base AS dependencies
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY libs/package.json ./libs/
COPY applications/web/package.json ./applications/web/
RUN pnpm install --frozen-lockfile

FROM base AS build
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=dependencies /app/libs/node_modules ./libs/node_modules
COPY --from=dependencies /app/applications/web/node_modules ./applications/web/node_modules
COPY . .

# Generate Prisma client
RUN pnpm db:generate

# Build the application
RUN pnpm build

FROM base AS production
# Copy node_modules
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/applications/web/node_modules ./applications/web/node_modules
COPY --from=build /app/libs/node_modules ./libs/node_modules

# Copy built application
COPY --from=build /app/applications/web/build ./applications/web/build

# Copy libs source (needed at runtime for the TypeScript paths)
COPY libs ./libs

# Copy Prisma schema and generated client
COPY prisma ./prisma

# Copy package files
COPY applications/web/package.json ./applications/web/
COPY libs/package.json ./libs/
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./

# Create directory for SQLite database
RUN mkdir -p /app/data

WORKDIR /app/applications/web
EXPOSE 3000

# Run migrations and start the server
CMD ["sh", "-c", "cd /app && pnpm db:push && cd /app/applications/web && pnpm start"]
