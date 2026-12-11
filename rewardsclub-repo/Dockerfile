FROM node:22-alpine
WORKDIR /app
COPY backend/ ./backend/
COPY frontend/ ./frontend/
WORKDIR /app/backend
ENV NODE_ENV=production
ENV PORT=4000
ENV FRONTEND_DIR=/app/frontend
EXPOSE 4000
CMD ["node", "server.js"]