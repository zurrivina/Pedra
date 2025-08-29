FROM node:20

# Crea el directorio de trabajo
WORKDIR /app

# Copia package.json y package-lock.json
COPY package*.json ./

# Instala dependencias
RUN npm install

# Copia el resto del código
COPY . .

# Expone el puerto interno que usa server.js
EXPOSE 8080

# Comando por defecto
CMD ["node", "server.js"]
