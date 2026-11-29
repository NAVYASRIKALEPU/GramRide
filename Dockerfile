FROM node:24-slim

WORKDIR /app

COPY package.json ./
COPY src ./src
COPY public ./public

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4000
ENV DB_PATH=/app/data/gramride.db
ENV SEED_ON_EMPTY=true

RUN mkdir -p /app/data

EXPOSE 4000

CMD ["node", "src/server.js"]
