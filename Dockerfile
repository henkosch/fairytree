# Magic Fairy Tree in a container. See docs/install.md; compose.yml runs it.
# From Node 25 on an effect by somebody else is kept from the network by Node, too (player/drawing/sandbox.js).
FROM node:26-alpine
# For the phone scan and the clips.
RUN apk add --no-cache ffmpeg

WORKDIR /tree
# Rarely another one, so what comes after it is not made anew every time.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY LICENSE server.js ./
COPY effects effects
COPY frontend frontend
COPY packaging/docker packaging/docker
COPY packaging/homeassistant/app-settings.js packaging/homeassistant/
COPY player player
COPY server server
COPY shared shared
COPY tools tools

# A new volume takes over the owner of this folder.
RUN mkdir /data && chown node:node /data
ENV NODE_ENV=production TREE_DATA=/data TREE_PORT=8765
VOLUME /data
EXPOSE 8765

# How Home Assistant knows an image that is an app (packaging/homeassistant/).
LABEL io.hass.type="app" io.hass.arch="aarch64|amd64"

# It says nothing about the tree, so it needs no password.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --start-interval=2s \
  CMD node -e "fetch('http://localhost:' + process.env.TREE_PORT + '/api/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"

# It gives up being root by itself. No shell in between: the server hears
# Docker's "stop" itself and gives the lights back.
CMD ["node", "packaging/docker/start-in-container.js"]
