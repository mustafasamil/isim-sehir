const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: "*" }
});

app.get('/manifest.json', (req, res) => {
    res.type('application/manifest+json');
    res.sendFile(__dirname + '/manifest.json');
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

const TURKISH_LETTERS = 'ABCÇDEFGHIİJKLMNOÖPRSŞTUÜVYZ'.split('');

const TURKISH_CITIES = new Set([
    'ADANA', 'ADIYAMAN', 'AFYONKARAHİSAR', 'AFYON', 'AĞRI', 'AMASYA', 'ANKARA', 'ANTALYA',
    'ARTVİN', 'AYDIN', 'BALIKESİR', 'BİLECİK', 'BİNGÖL', 'BİTLİS', 'BOLU', 'BURDUR',
    'BURSA', 'ÇANAKKALE', 'ÇANKIRI', 'ÇORUM', 'DENİZLİ', 'DİYARBAKIR', 'EDİRNE',
    'ELAZIĞ', 'ERZİNCAN', 'ERZURUM', 'ESKİŞEHİR', 'GAZİANTEP', 'GİRESUN', 'GÜMÜŞHANE',
    'HAKKARİ', 'HATAY', 'ISPARTA', 'MERSİN', 'İÇEL', 'İSTANBUL', 'İZMİR', 'KARS',
    'KASTAMONU', 'KAYSERİ', 'KIRKLARELİ', 'KIRŞEHİR', 'KOCAELİ', 'KONYA', 'KÜTAHYA',
    'MALATYA', 'MANİSA', 'KAHRAMANMARAŞ', 'MARAŞ', 'MARDİN', 'MUĞLA', 'MUŞ', 'NEVŞEHİR',
    'NİĞDE', 'ORDU', 'RİZE', 'SAKARYA', 'SAMSUN', 'SİİRT', 'SİNOP', 'SİVAS', 'TEKİRDAĞ',
    'TOKAT', 'TRABZON', 'TUNCELİ', 'ŞANLIURFA', 'URFA', 'UŞAK', 'VAN', 'YOZGAT',
    'ZONGULDAK', 'AKSARAY', 'BAYBURT', 'KARAMAN', 'KIRIKKALE', 'BATMAN', 'ŞIRNAK',
    'BARTIN', 'ARDAHAN', 'IĞDIR', 'YALOVA', 'KARABÜK', 'KİLİS', 'OSMANİYE', 'DÜZCE'
]);

const validationCache = new Map();

function generateRoomCode() {
    let code;
    do {
        code = Math.random().toString(36).substring(2, 7).toUpperCase();
    } while (rooms[code]);
    return code;
}

// Sunucu dil paketinden bağımsız GARANTİ Türkçe BÜYÜK harf dönüşümü
function normalizeTr(text) {
    if (!text || typeof text !== 'string') return '';
    return text
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/i/g, 'İ')
        .replace(/ı/g, 'I')
        .replace(/ş/g, 'Ş')
        .replace(/ğ/g, 'Ğ')
        .replace(/ü/g, 'Ü')
        .replace(/ö/g, 'Ö')
        .replace(/ç/g, 'Ç')
        .toUpperCase();
}

// Sunucu dil paketinden bağımsız GARANTİ Türkçe KÜÇÜK harf dönüşümü (TDK sorguları için)
function lowerTr(text) {
    if (!text || typeof text !== 'string') return '';
    return text
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/İ/g, 'i')
        .replace(/I/g, 'ı')
        .replace(/Ş/g, 'ş')
        .replace(/Ğ/g, 'ğ')
        .replace(/Ü/g, 'ü')
        .replace(/Ö/g, 'ö')
        .replace(/Ç/g, 'ç')
        .toLowerCase();
}

// Anlamsız harf dizilerini ("aaaa", "şlkj", "bxbxb") yakalayan Türkçe yapı kontrolü
function isPlausibleTurkishWord(normWord) {
    if (!normWord || normWord.length < 2) return false;
    if (!/^[ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ\s'-]+$/.test(normWord)) return false;

    // Aynı harfin 3 kez arka arkaya gelmesi ("AAA", "İİİ") geçersizdir
    if (/(.)\1\1/.test(normWord)) return false;

    // Türkçe kelimelerde en az bir sesli harf bulunmalıdır
    if (!/[AEIİOÖUÜ]/.test(normWord)) return false;

    return true;
}

async function checkTdkWord(word) {
    const query = lowerTr(word);
    if (!query) return false;

    if (validationCache.has(query)) {
        return validationCache.get(query);
    }

    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3500);

        const response = await fetch(`https://sozluk.gov.tr/gts?ara=${encodeURIComponent(query)}`, {
            signal: controller.signal,
            headers: { 'User-Agent': 'Mozilla/5.0' }
        });
        clearTimeout(timeout);

        if (!response.ok) return true;
        const data = await response.json();
        const isValid = Array.isArray(data) && data.length > 0;

        validationCache.set(query, isValid);
        return isValid;
    } catch (err) {
        return true;
    }
}

async function validateAnswer(category, normWord, targetLetter) {
    if (!normWord) return { valid: false, reason: 'empty' };
    if (!normWord.startsWith(targetLetter)) return { valid: false, reason: 'wrong_letter' };
    if (!isPlausibleTurkishWord(normWord)) return { valid: false, reason: 'invalid' };

    // 1. ŞEHİR: Kesin 81 il kontrolü
    if (category === 'Şehir') {
        return TURKISH_CITIES.has(normWord)
            ? { valid: true, reason: 'valid' }
            : { valid: false, reason: 'invalid' };
    }

    // 2. İSİM ve FİLM / DİZİ: Özel adlar TDK sözlükte yer almaz, Türkçe kelime yapısı yeterlidir
    if (category === 'İsim' || category === 'Film / Dizi') {
        return { valid: true, reason: 'valid' };
    }

    // 3. YEMEK: Önce TDK'ya bak; özel yemek adı (ör. İskender, Ali Nazik) ise geçerli say
    if (category === 'Yemek') {
        const inTdk = await checkTdkWord(normWord);
        if (inTdk) return { valid: true, reason: 'valid' };
        return normWord.length >= 3
            ? { valid: true, reason: 'valid' }
            : { valid: false, reason: 'invalid' };
    }

    // 4. DİĞER KATEGORİLER (Hayvan, Bitki, Eşya, Ülke, Meslek): TDK Sözlük kontrolü
    const fullMatch = await checkTdkWord(normWord);
    if (fullMatch) {
        return { valid: true, reason: 'valid' };
    }

    const parts = normWord.split(' ').filter(p => p.length >= 2);
    if (parts.length > 1) {
        for (const part of parts) {
            const partMatch = await checkTdkWord(part);
            if (partMatch) {
                return { valid: true, reason: 'valid' };
            }
        }
    }

    return { valid: false, reason: 'invalid' };
}

async function runAutoValidation(room) {
    const targetLetter = normalizeTr(room.currentLetter);
    room.autoValidation = {};

    const tasks = [];
    room.players.forEach(p => {
        room.autoValidation[p.id] = {};
        room.activeCategories.forEach(cat => {
            const rawWord = (room.answers[p.id] && room.answers[p.id][cat]) || '';
            const normWord = normalizeTr(rawWord);

            tasks.push(
                validateAnswer(cat, normWord, targetLetter).then(result => {
                    room.autoValidation[p.id][cat] = result;
                })
            );
        });
    });

    await Promise.all(tasks);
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

            const autoRes = (room.autoValidation && room.autoValidation[p.id] && room.autoValidation[p.id][cat]) || {
                valid: normWord.length > 0 && normWord.startsWith(targetLetter),
                reason: !normWord ? 'empty' : (!normWord.startsWith(targetLetter) ? 'wrong_letter' : 'valid')
            };

            const isRejected = autoRes.valid && totalPlayers > 1 && voters.length >= rejectionThreshold;

            let status = 'valid';
            if (!normWord) status = 'empty';
            else if (autoRes.reason === 'wrong_letter') status = 'wrong_letter';
            else if (!autoRes.valid) status = 'rejected';
            else if (isRejected) status = 'rejected';

            evaluation[p.id].items[cat] = {
                rawWord: rawWord.trim(),
                normWord,
                voters,
                rejectionThreshold,
                isRejected: status === 'rejected',
                autoInvalid: !autoRes.valid && autoRes.reason === 'invalid',
                points: 0,
                status
            };

            if (status === 'valid') {
                wordCounts[normWord] = (wordCounts[normWord] || 0) + 1;
            }
        });

        // Kategoride toplam kaç geçerli cevap verildiğini bul
        const totalValidInCategory = Object.values(wordCounts).reduce((sum, count) => sum + count, 0);

        room.players.forEach(p => {
            const item = evaluation[p.id].items[cat];
            if (item.status === 'valid') {
                if (totalValidInCategory === 1) {
                    item.points = 20; // Kategoride tek doğru bilen kişi: 20 puan
                } else {
                    item.points = wordCounts[item.normWord] === 1 ? 10 : 5; // Farklı doğru: 10, Aynı doğru: 5
                }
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
            objections: {},
            autoValidation: {}
        };

        socket.join(roomCode);
        socket.emit('enteredRoom', {
            roomCode,
            players: rooms[roomCode].players,
            hostId: rooms[roomCode].host,
            activeCategories: rooms[roomCode].activeCategories
        });
    });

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
        room.autoValidation = {};
        room.players.forEach(p => { p.filledCount = 0; });

        io.to(roomCode).emit('gameStarted', {
            letter: selectedLetter,
            roundNumber: room.usedLetters.length,
            activeCategories: room.activeCategories,
            players: room.players,
            hostId: room.host
        });
    });

    socket.on('updateProgress', ({ roomCode, filledCount }) => {
        const room = rooms[roomCode];
        if (!room || room.gameState !== 'playing') return;

        const player = room.players.find(p => p.id === socket.id);
        if (!player) return;

        player.filledCount = Math.max(0, Math.min(room.activeCategories.length, Number(filledCount) || 0));
        broadcastRoomState(roomCode);
    });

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

    socket.on('submitAnswers', async ({ roomCode, answers }) => {
        const room = rooms[roomCode];
        if (!room) return;

        room.answers[socket.id] = answers || {};

        if (Object.keys(room.answers).length >= room.players.length) {
            await runAutoValidation(room);
            const evaluation = evaluateRound(room);
            io.to(roomCode).emit('displayScoring', {
                evaluation,
                hostId: room.host,
                activeCategories: room.activeCategories
            });
        }
    });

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

    socket.on('disconnect', async () => {
        for (const roomCode of Object.keys(rooms)) {
            const room = rooms[roomCode];
            if (!room) continue;

            const index = room.players.findIndex(p => p.id === socket.id);
            if (index === -1) continue;

            room.players.splice(index, 1);
            room.finishedPlayers.delete(socket.id);

            if (room.players.length === 0) {
                if (room.timer) clearTimeout(room.timer);
                delete rooms[roomCode];
                continue;
            }

            if (room.host === socket.id) {
                room.host = room.players[0].id;
            }

            broadcastRoomState(roomCode);

            if (room.gameState === 'playing' && room.finishedPlayers.size >= room.players.length) {
                endRound(roomCode);
            }

            if (room.gameState === 'scoring' && room.players.every(p => room.answers[p.id])) {
                await runAutoValidation(room);
                const evaluation = evaluateRound(room);
                io.to(roomCode).emit('displayScoring', {
                    evaluation,
                    hostId: room.host,
                    activeCategories: room.activeCategories
                });
            }
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`İsim Şehir Sunucusu port ${PORT} üzerinde çalışıyor.`);
});