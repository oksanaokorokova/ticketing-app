# Recipe for the frontend container.
# For Stage 0 we run Vite's dev server directly. A production-optimized
# build (compiled static files) can be added in a later stage.

FROM node:20-alpine

WORKDIR /app

# Install dependencies first (better caching, same idea as the backend).
COPY package.json ./
RUN npm install

# Copy the rest of the frontend source.
COPY . .

# Vite dev server port.
EXPOSE 5173

# Start the dev server, reachable from outside the container.
CMD ["npm", "run", "dev"]
