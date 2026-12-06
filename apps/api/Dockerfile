FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm install
COPY tsconfig.base.json ./
COPY apps/api apps/api
RUN npm run build --workspace @clientpulse/api
ENV NODE_ENV=production
EXPOSE 4000
CMD ["node","apps/api/dist/index.js"]