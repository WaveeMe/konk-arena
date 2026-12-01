'use strict';
/**
 * КонкАрена: Бильярд — сервер (каркас).
 * Express раздаёт client/ (корень) и shared/ (/shared); Socket.io на том же порту.
 * Игровой логики пока нет — только лог подключений. Сеть/комнаты — зона агента «Сеть».
 */
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const Config = require('../shared/config.js');

const PORT = process.env.PORT || 3000;
const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use('/shared', express.static(path.join(__dirname, '..', 'shared')));
app.use(express.static(path.join(__dirname, '..', 'client')));

io.on('connection', (socket) => {
  console.log('[+] подключился', socket.id);
  socket.on('disconnect', (reason) => console.log('[-] отключился', socket.id, reason));
});

server.listen(PORT, () => {
  console.log('КонкАрена: Бильярд на http://localhost:' + PORT +
    ' (тик ' + Config.net.tickRate + ' Гц, снимки ' + Config.net.snapshotRate + ' Гц)');
});
