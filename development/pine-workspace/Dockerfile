FROM node:22.16.0-bookworm-slim
WORKDIR /app
RUN npm install --ignore-scripts --no-audit --no-fund --no-save pinets@0.13.1
COPY input-overrides.mjs /app/input-overrides.mjs
COPY pine-output.mjs /app/pine-output.mjs
COPY snapshot-provider.mjs /app/snapshot-provider.mjs
COPY runner.mjs /app/runner.mjs
USER node
ENTRYPOINT ["node","--max-old-space-size=128","/app/runner.mjs"]
