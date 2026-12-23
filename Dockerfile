# syntax=docker/dockerfile:1

# ---- Build stage ----
FROM node:24-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src

RUN npm run build

# ---- Production stage ----
FROM node:24-alpine AS runner

LABEL org.opencontainers.image.title="geo-explorer" \
      org.opencontainers.image.description="Servidor MCP de trilhas de aprendizagem, desafios e certificados"

WORKDIR /app
ENV NODE_ENV=production \
    GEO_DATA_DIR=/data

COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist

# O servidor não roda como root. /data guarda progresso, certificados e o segredo de assinatura.
RUN addgroup -S geoexplorer && adduser -S geoexplorer -G geoexplorer \
    && mkdir -p /data && chown geoexplorer:geoexplorer /data
USER geoexplorer
VOLUME ["/data"]

# Por padrão o servidor MCP se comunica via stdio. O comando `http` (verificação pública, somente leitura) usa a porta 8080:
#   docker run --rm -p 8080:8080 -e GEO_HTTP_HOST=0.0.0.0 -v geo-data:/data geo-explorer http
# Rode o MCP com: docker run -i --rm -v geo-data:/data geo-explorer
EXPOSE 8080
ENTRYPOINT ["node", "dist/index.js"]
