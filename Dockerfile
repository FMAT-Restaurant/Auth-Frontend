# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

# Set default API base URL for container environment
ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

RUN npm run build

# Production stage with Nginx
FROM nginx:alpine AS runner

COPY --from=builder /app/dist /usr/share/nginx/html
# La imagen de nginx procesa /etc/nginx/templates/*.template al arrancar y solo
# sustituye variables de entorno definidas (las de nginx como $host se conservan).
COPY nginx.conf /etc/nginx/templates/default.conf.template
# Cabeceras de seguridad compartidas por las locations de nginx.conf
COPY nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf

# Destino del API Gateway para /api/ (sobrescribible con -e GATEWAY_UPSTREAM=...)
ENV GATEWAY_UPSTREAM=http://fmat-api-gateway:8000
# Servidor de cada microfrontend para /remote/<módulo>/ (sobrescribibles con -e).
# Por defecto, los puertos de desarrollo de cada equipo en la máquina anfitriona.
ENV REMOTE_SALA_UPSTREAM=http://host.docker.internal:5174     REMOTE_MENU_UPSTREAM=http://host.docker.internal:5173     REMOTE_INVENTARIO_UPSTREAM=http://host.docker.internal:5176     REMOTE_ORDENES_UPSTREAM=http://host.docker.internal:5177     REMOTE_COCINA_UPSTREAM=http://host.docker.internal:5179     REMOTE_CAJA_UPSTREAM=http://host.docker.internal:5178
# La imagen de nginx calcula NGINX_LOCAL_RESOLVERS desde /etc/resolv.conf para
# resolver nombres en cada petición (nginx arranca sin el Gateway encendido).
ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
