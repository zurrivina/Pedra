const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 8080;

app.use('../schools/Costa da Morte/Mens', express.static(path.join(__dirname, '../schools/Costa da Morte/Mens'))); // TODO: Cambiar a que genere las paths a partir de bd
app.use('/scripts', express.static(path.join(__dirname, 'scripts')));
app.use('/styles', express.static(path.join(__dirname, 'styles')));

const assetsDir = path.join(__dirname, '../schools/Costa da Morte/Mens');
fs.readdirSync(assetsDir, { withFileTypes: true }).forEach(dirent => {
  if (dirent.isDirectory()) {
    const tilesetPath = path.join(assetsDir, dirent.name, 'tileset.json');
    if (fs.existsSync(tilesetPath)) {
      app.use(`/${dirent.name}`, express.static(path.join(assetsDir, dirent.name)));
    }
  }
});


// Generar rutas automáticas para cada carpeta en assets

// Usar template.html para servir HTML dinámico por cada bloque
const templatePath = path.join(__dirname, 'public', 'template.html');
const templateHtml = fs.readFileSync(templatePath, 'utf8');

const editionTemplatePath = path.join(__dirname, 'public', 'editor.html');
const editionTemplateHtml = fs.readFileSync(editionTemplatePath, 'utf8');

fs.readdirSync(assetsDir, { withFileTypes: true }).forEach(dirent => {
  if (dirent.isDirectory()) {
    const blockName = dirent.name;
    app.get(`/${blockName}`, (req, res) => {
      const html = templateHtml
        .replace(/{{block}}/g, blockName)
        .replace(/{{port}}/g, PORT);
      res.setHeader('Content-Type', 'text/html');
      res.send(html);
    });
    app.get(`/${blockName}/editor`, (req, res) => {
      const html = editionTemplateHtml
        .replace(/{{block}}/g, blockName)
        .replace(/{{port}}/g, PORT);
      res.setHeader('Content-Type', 'text/html');
      res.send(html);
    });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});