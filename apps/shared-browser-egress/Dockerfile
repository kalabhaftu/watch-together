FROM node:26.15.1-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214

ENV NODE_ENV=production \
    SHARED_BROWSER_EGRESS_BIND_HOST=0.0.0.0 \
    SHARED_BROWSER_EGRESS_PORT=3128

WORKDIR /app
COPY apps/shared-browser-egress/dist/apps/shared-browser-egress/src ./src
USER node
EXPOSE 3128
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:3128/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "src/main.js"]
