# Recipe for the backend container.

# Start from an official, lightweight Node.js image.
FROM node:20-alpine

# All following commands run inside this folder in the container.
WORKDIR /app

# Copy dependency lists first and install them.
# (Copying these before the rest of the code lets Docker cache the
#  install step, so it only re-runs when dependencies change.)
COPY package.json ./
RUN npm install

# Now copy the actual source code.
COPY . .

# Document which port the app uses inside the container.
EXPOSE 3000

# Command that starts the server when the container runs.
CMD ["npm", "start"]
