# Magic Fairy Tree in a container. See docs/install.md; compose.yml runs it.
# From Node 25 on an effect by somebody else is kept from the network by Node, too (player/fence.js).
FROM node:26-alpine
# For the phone scan and the clips.
RUN apk add --no-cache ffmpeg

WORKDIR /tree
COPY package.json server.js start-in-container.js ./
COPY common common
COPY drivers drivers
COPY homeassistant/app-settings.js homeassistant/
COPY player player
COPY scan scan
COPY server server
COPY tools tools
COPY web web

# A new volume takes over the owner of this folder.
RUN mkdir /data && chown node:node /data
ENV NODE_ENV=production TREE_DATA=/data TREE_PORT=8765
VOLUME /data
EXPOSE 8765

# How Home Assistant knows an image that is an app (homeassistant/).
LABEL io.hass.type="app" io.hass.arch="aarch64|amd64"

# With a password set the answer is 401: that is healthy too.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --start-interval=2s \
  CMD node -e "fetch('http://localhost:' + process.env.TREE_PORT + '/api/state').then(r => process.exit(r.status < 500 ? 0 : 1), () => process.exit(1))"

# It gives up being root by itself. No shell in between: the server hears
# Docker's "stop" itself and gives the lights back.
CMD ["node", "start-in-container.js"]
