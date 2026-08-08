FROM node:20-alpine

WORKDIR /app

# Copy package descriptors
COPY package*.json ./

# Install production dependencies
RUN npm ci --only=production

# Copy application source
COPY . .

# Create uploads directory with correct permissions
RUN mkdir -p uploads && chown -R node:node uploads

USER node

EXPOSE 3000

CMD ["node", "src/index.js"]
