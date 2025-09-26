FROM node:20-alpine

# Crea el directorio de trabajo
WORKDIR /app

# Copia package.json y package-lock.json
COPY ./frontend/package*.json ./

# Instala dependencias de producción
RUN npm install --only=production

# Copia el resto del código
COPY ./frontend .
COPY ./3dmodels ./3dmodels

# Expone el puerto interno que usa server.js
EXPOSE 8080

# Comando por defecto
CMD ["node", "server.js"]
