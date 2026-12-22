FROM node:24-alpine
WORKDIR /app
COPY --chown=node:node package.json .
COPY --chown=node:node public ./public
COPY --chown=node:node server ./server
RUN mkdir -p /var/lib/juljulpang && chown node:node /var/lib/juljulpang && chmod 700 /var/lib/juljulpang
USER node
ENV PORT=3000 HOST=0.0.0.0 GENRANK_CACHE_DIR=/var/lib/juljulpang
VOLUME ["/var/lib/juljulpang"]
EXPOSE 3000
CMD ["node","server/main.mjs"]
