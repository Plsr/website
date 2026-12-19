# Serve the static files in public/ with nginx.
# Coolify takes its upstream port from the image's EXPOSE lines,
# so keep this on the nginx default (80) and don't EXPOSE anything else.
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY public /usr/share/nginx/html
