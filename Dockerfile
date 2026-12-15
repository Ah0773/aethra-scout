FROM node:24-bookworm-slim
WORKDIR /srv/scout
ENV NODE_ENV=production SCOUT_PUBLIC_FEED=geckoterminal
COPY --chown=node:node hosted.mjs ./
COPY --chown=node:node lib/assets.mjs lib/market.mjs lib/curve.mjs lib/analyst.mjs lib/hosted-snapshot.mjs ./lib/
COPY --chown=node:node web/ ./web/
USER node
CMD ["node", "hosted.mjs"]
