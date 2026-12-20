const express = require('express');
const { app: apiApp } = require('./backend/server');

const app = express();
app.use(apiApp);

module.exports = app;
