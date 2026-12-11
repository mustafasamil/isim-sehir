const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: "*" }
});

app.use(express.static(__dirname));

const rooms = {};

const ALL_CATEGORIES = [
    'İsim',
    'Şehir',
    'Hayvan',
    'Bitki',
    'Eşya',
    'Ülke',
    'Yemek',
    'Film / Dizi',
    'Meslek'
];

// Türkçede kelime başında bulunmayan Ğ hariç harf havuzu
const TURKISH_LETTERS = 'ABCÇDEFGHIİJKLMNOÖPRSŞTUÜVYZ'.split('');

function generateRoomCode() {
    let code;
    do {
        code = Math.random().toString(36).substring(2, 7).toUpperCase();
    } while (rooms[code]);
    return code;
}

function normalizeTr(text) {
    if (!text || typeof text !== 'string') return '';
    return text.trim().toLocaleUpperCase('tr-TR');
}

function evaluateRound(room) {
    const targetLetter = normalizeTr(room.currentLetter);
    const totalPlayers = room.players.length;
    const rejectionThreshold = totalPlayers > 1 ? Math.ceil((totalPlayers - 1) / 2) : 1;

    const evaluation = {};
    room.players.forEach(p => {
        evaluation[p.id] = {
            username: p.username,
            items: {},
            roundTotal: 0
        };
    });

    room.activeCategories.forEach(cat => {
        const wordCounts = {};

        room.players.forEach(p => {
            const rawWord = (room.answers[p.id] && room.answers[p.id][cat]) || '';
            const normWord = normalizeTr(rawWord);
            const voteKey = `${p.id}::${cat}`;
            const voters = room.objections[voteKey] ? Array.from(room.objections[voteKey]) : [];

            const startsCorrectly = normWord.length > 0 && normWord.startsWith(targetLetter);
            const isRejected = startsCorrectly && totalPlayers > 1 && voters.length >= rejectionThreshold;

            let status = 'valid';
            if (!normWord) status = 'empty';
            else if (!startsCorrectly) status = 'wrong_letter';
            else if (isRejected) status = 'rejected';

            evaluation[p.id].items[cat] = {
                rawWord: rawWord.trim(),
                normWord,
                voters,
                rejectionThreshold,
                isRejected,
                points: 0,
                status
            };

            if (status === 'valid') {
                wordCounts[normWord] = (wordCounts[normWord] || 0) + 1;
            }
        });

        room.players.forEach(p => {
            const item = evaluation[p.id].items[cat];
            if (item.status === 'valid') {
                item.points = wordCounts[item.normWord] === 1 ? 10 : 5;
                evaluation[p.id].roundTotal += item.points;
            }
        });
    });

    return evaluation;
}

function endRound(roomCode) {
    const room = rooms[roomCode];
    if (!room || room.gameState !== 'playing') return;

    if (room.timer) {
        clearTimeout(room.timer);
        room.timer = null;
    }

    room.gameState = 'scoring';
    room.timerStarted = false;
    io.to(roomCode).emit('stopWriting');
}

function broadcastRoomState(roomCode) {
    const room = rooms[roomCode];
    if (!room) return;
    io.to(roomCode).emit('roomUpdated', {
        players: room.players,
        hostId: room.host,
        activeCategories: room.activeCategories,
        finishedIds: Array.from(room.finishedPlayers)
    });
}

io.on('connection', (socket) => {
    // 1. ODA OLUŞTURMA
    socket.on('createRoom', ({ username }) => {
        const cleanName = (username || '').trim();
        if (!cleanName) return socket.emit('errorMsg', 'Lütfen geçerli bir isim girin.');

        const roomCode = generateRoomCode();
        rooms[roomCode] = {
            host: socket.id,
            players: [{ id: socket.id, username: cleanName, score: 0, filledCount: 0 }],
            activeCategories: [...ALL_CATEGORIES],
            gameState: 'lobby',
            currentLetter: '',
            usedLetters: [],
            timerStarted: false,
            timer: null,
            finishedPlayers: new Set(),
            answers: {},
            objections: {}
        };

        socket.join(roomCode);
        socket.emit('enteredRoom', {
            roomCode,
            players: rooms[roomCode].players,
            hostId: rooms[roomCode].host,
            activeCategories: rooms[roomCode].activeCategories
        });
    });

    // 2. ODAYA KATILMA
    socket.on('joinRoom', ({ roomCode, username }) => {
        const cleanCode = normalizeTr(roomCode);
        const cleanName = (username || '').trim();
        const room = rooms[cleanCode];

        if (!cleanName) return socket.emit('errorMsg', 'Lütfen geçerli bir isim girin.');
        if (!room) return socket.emit('errorMsg', 'Oda bulunamadı! Kodu kontrol edin.');
        if (room.gameState !== 'lobby') return socket.emit('errorMsg', 'Oyun şu an devam ediyor, lobiye girilemez.');
        if (room.players.length >= 10) return socket.emit('errorMsg', 'Oda dolu! (En fazla 10 kişi)');

        room.players.push({ id: socket.id, username: cleanName, score: 0, filledCount: 0 });
        socket.join(cleanCode);

        socket.emit('enteredRoom', {
            roomCode: cleanCode,
            players: room.players,
            hostId: room.host,
            activeCategories: room.activeCategories
        });

        broadcastRoomState(cleanCode);
    });

    // 3. AKTİF KATEGORİLERİ SEÇME / KALDIRMA (KURUCU)
    socket.on('toggleCategory', ({ roomCode, category }) => {
        const room = rooms[roomCode];
        if (!room || room.host !== socket.id) return;
        if (room.gameState === 'playing') return;
        if (!ALL_CATEGORIES.includes(category)) return;

        const exists = room.activeCategories.includes(category);
        if (exists) {
            if (room.activeCategories.length <= 1) return;
            room.activeCategories = room.activeCategories.filter(c => c !== category);
        } else {
            room.activeCategories = ALL_CATEGORIES.filter(
                c => c === category || room.activeCategories.includes(c)
            );
        }

        broadcastRoomState(roomCode);
    });

    // 4. YENİ TUR BAŞLATMA (KURUCU)
    socket.on('startGame', ({ roomCode }) => {
        const room = rooms[roomCode];
        if (!room || room.host !== socket.id) return;

        if (room.timer) {
            clearTimeout(room.timer);
            room.timer = null;
        }

        let available = TURKISH_LETTERS.filter(l => !room.usedLetters.includes(l));
        if (available.length === 0) {
            room.usedLetters = [];
            available = [...TURKISH_LETTERS];
        }
        const selectedLetter = available[Math.floor(Math.random() * available.length)];
        room.usedLetters.push(selectedLetter);

        room.gameState = 'playing';
        room.currentLetter = selectedLetter;
        room.timerStarted = false;
        room.finishedPlayers = new Set();
        room.answers = {};
        room.objections = {};
        room.players.forEach(p => { p.filledCount = 0; });

        io.to(roomCode).emit('gameStarted', {
            letter: selectedLetter,
            roundNumber: room.usedLetters.length,
            activeCategories: room.activeCategories,
            players: room.players,
            hostId: room.host
        });
    });

    // 5. ANLIK İLERLEME BİLDİRİMİ ("YAZIYOR... 5/9")
    socket.on('updateProgress', ({ roomCode, filledCount }) => {
        const room = rooms[roomCode];
        if (!room || room.gameState !== 'playing') return;

        const player = room.players.find(p => p.id === socket.id);
        if (!player) return;

        player.filledCount = Math.max(0, Math.min(room.activeCategories.length, Number(filledCount) || 0));
        broadcastRoomState(roomCode);
    });

    // 6. BİRİ "DUR! ELİNİ BİTİR" DEDİĞİNDE 60 SANİYE GERİ SAYIM BAŞLATMA
    socket.on('playerFinished', ({ roomCode }) => {
        const room = rooms[roomCode];
        if (!room || room.gameState !== 'playing') return;

        room.finishedPlayers.add(socket.id);
        broadcastRoomState(roomCode);

        if (room.finishedPlayers.size >= room.players.length) {
            return endRound(roomCode);
        }

        if (!room.timerStarted) {
            room.timerStarted = true;
            const finisher = room.players.find(p => p.id === socket.id);
            const finisherName = finisher ? finisher.username : 'Bir oyuncu';

            io.to(roomCode).emit('startCountdown', {
                duration: 60,
                finisherName
            });

            room.timer = setTimeout(() => {
                endRound(roomCode);
            }, 60000);
        }
    });

    // 7. CEVAPLARI TOPLAMA VE OYLAMA EKRANINI AÇMA
    socket.on('submitAnswers', ({ roomCode, answers }) => {
        const room = rooms[roomCode];
        if (!room) return;

        room.answers[socket.id] = answers || {};

        if (Object.keys(room.answers).length >= room.players.length) {
            const evaluation = evaluateRound(room);
            io.to(roomCode).emit('displayScoring', {
                evaluation,
                hostId: room.host,
                activeCategories: room.activeCategories
            });
        }
    });

    // 8. CANLI İTİRAZ OYLAMASI
    socket.on('toggleObjection', ({ roomCode, targetPlayerId, category }) => {
        const room = rooms[roomCode];
        if (!room || room.gameState !== 'scoring') return;
        if (socket.id === targetPlayerId) return;

        const voteKey = `${targetPlayerId}::${category}`;
        if (!room.objections[voteKey]) {
            room.objections[voteKey] = new Set();
        }

        if (room.objections[voteKey].has(socket.id)) {
            room.objections[voteKey].delete(socket.id);
        } else {
            room.objections[voteKey].add(socket.id);
        }

        const evaluation = evaluateRound(room);
        io.to(roomCode).emit('scoringUpdated', { evaluation });
    });

    // 9. TUR PUANLARINI GENEL TABLOYA İŞLEME (KURUCU)
    socket.on('finalizeRound', ({ roomCode }) => {
        const room = rooms[roomCode];
        if (!room || room.host !== socket.id || room.gameState !== 'scoring') return;

        const evaluation = evaluateRound(room);
        room.players.forEach(p => {
            if (evaluation[p.id]) {
                p.score += evaluation[p.id].roundTotal;
            }
        });

        room.gameState = 'leaderboard';
        const sortedPlayers = [...room.players].sort((a, b) => b.score - a.score);

        io.to(roomCode).emit('roundFinalized', {
            players: sortedPlayers,
            hostId: room.host,
            activeCategories: room.activeCategories
        });
    });

    // 10. BAĞLANTI KOPMA YÖNETİMİ
    socket.on('disconnect', () => {
        Object.keys(rooms).forEach(roomCode => {
            const room = rooms[roomCode];
            const index = room.players.findIndex(p => p.id === socket.id);
            if (index === -1) return;

            room.players.splice(index, 1);
            room.finishedPlayers.delete(socket.id);

            if (room.players.length === 0) {
                if (room.timer) clearTimeout(room.timer);
                delete rooms[roomCode];
                return;
            }

            if (room.host === socket.id) {
                room.host = room.players[0].id;
            }

            broadcastRoomState(roomCode);

            if (room.gameState === 'playing' && room.finishedPlayers.size >= room.players.length) {
                endRound(roomCode);
            }

            if (room.gameState === 'scoring' && room.players.every(p => room.answers[p.id])) {
                const evaluation = evaluateRound(room);
                io.to(roomCode).emit('displayScoring', {
                    evaluation,
                    hostId: room.host,
                    activeCategories: room.activeCategories
                });
            }
        });
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`İsim Şehir Sunucusu port ${PORT} üzerinde çalışıyor.`);
});