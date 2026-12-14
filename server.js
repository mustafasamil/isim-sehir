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

const WORLD_COUNTRIES = new Set([
    'AFGANİSTAN', 'ALMANYA', 'AMERİKA', 'AMERİKA BİRLEŞİK DEVLETLERİ', 'ABD', 'ANDORRA',
    'ANGOLA', 'ANTİGUA VE BARBUDA', 'ARJANTİN', 'ARNAVUTLUK', 'AVUSTRALYA', 'AVUSTURYA',
    'AZERBAYCAN', 'BAHAMALAR', 'BAHREYN', 'BANGLADEŞ', 'BARBADOS', 'BELARUS', 'BEYAZ RUSYA',
    'BELÇİKA', 'BELİZE', 'BENİN', 'BHUTAN', 'BİRLEŞİK ARAP EMİRLİKLERİ', 'BAE',
    'BİRLEŞİK KRALLIK', 'İNGİLTERE', 'BOLİVYA', 'BOSNA HERSEK', 'BOSNA-HERSEK', 'BOTSVANA',
    'BREZİLYA', 'BRUNEİ', 'BULGARİSTAN', 'BURKİNA FASO', 'BURUNDİ', 'CEZAYİR', 'CİBUTİ',
    'ÇAD', 'ÇEKYA', 'ÇEK CUMHURİYETİ', 'ÇİN', 'DANİMARKA', 'DOĞU TİMOR', 'DOMİNİK',
    'DOMİNİK CUMHURİYETİ', 'EKVADOR', 'EKVATOR GİNESİ', 'EL SALVADOR', 'ENDONEZYA',
    'ERİTRE', 'ERMENİSTAN', 'ESTONYA', 'ESVATİNİ', 'ETİYOPYA', 'FAS', 'FİJİ', 'FİLDİŞİ SAHİLİ',
    'FİLİPİNLER', 'FİLİSTİN', 'FİNLANDİYA', 'FRANSA', 'GABON', 'GAMBİYA', 'GANA', 'GİNE',
    'GİNE BİSSAU', 'GRENADA', 'GUATEMALA', 'GUYANA', 'GÜNEY AFRİKA', 'GÜNEY KORE',
    'GÜNEY SUDAN', 'GÜRCİSTAN', 'HAİTİ', 'HIRVATİSTAN', 'HİNDİSTAN', 'HOLLANDA', 'HONDURAS',
    'IRAK', 'İRAN', 'İRLANDA', 'İSPANYA', 'İSRAİL', 'İSVEÇ', 'İSVİÇRE', 'İTALYA', 'İZLANDA',
    'JAMAİKA', 'JAPONYA', 'KAMBOÇYA', 'KAMERUN', 'KANADA', 'KARADAĞ', 'KATAR', 'KAZAKİSTAN',
    'KENYA', 'KIBRIS', 'KUZEY KIBRIS', 'KKTC', 'KIRGIZİSTAN', 'KİRİBATİ', 'KOLOMBİYA',
    'KOMORLAR', 'KONGO', 'KOSTA RİKA', 'KUVEYT', 'KUZEY KORE', 'KUZEY MAKEDONYA', 'MAKEDONYA',
    'KÜBA', 'LAOS', 'LESOTHO', 'LETONYA', 'LİBERYA', 'LİBYA', 'LİHTENŞTAYN', 'LİTVANYA',
    'LÜBNAN', 'LÜKSEMBURG', 'MACARİSTAN', 'MADAGASKAR', 'MALAVİ', 'MALDİVLER', 'MALEZYA',
    'MALİ', 'MALTA', 'MARSHALL ADALARI', 'MAURİTİUS', 'MEKSİKA', 'MISIR', 'MİKRONEZYA',
    'MOĞOLİSTAN', 'MOLDOVA', 'MONAKO', 'MORİTANYA', 'MOZAMBİK', 'MYANMAR', 'NAMİBYA', 'NAURU',
    'NEPAL', 'NİJER', 'NİJERYA', 'NİKARAGUA', 'NORVEÇ', 'ORTA AFRİKA CUMHURİYETİ', 'ÖZBEKİSTAN',
    'PAKİSTAN', 'PALAU', 'PANAMA', 'PAPUA YENİ GİNE', 'PARAGUAY', 'PERU', 'POLONYA', 'PORTEKİZ',
    'ROMANYA', 'RUANDA', 'RUSYA', 'SAİNT KİTTS VE NEVİS', 'SAİNT LUCİA', 'SAMOA', 'SAN MARİNO',
    'SENEGAL', 'SEYŞELLER', 'SIRBİSTAN', 'SİERRA LEONE', 'SİNGAPUR', 'SLOVAKYA', 'SLOVENYA',
    'SOLOMON ADALARI', 'SOMALİ', 'SRİ LANKA', 'SUDAN', 'SURİNAM', 'SURİYE', 'SUUDİ ARABİSTAN',
    'ŞİLİ', 'TACİKİSTAN', 'TANZANYA', 'TAYLAND', 'TAYVAN', 'TOGO', 'TONGA', 'TRİNİDAD VE TOBAGO',
    'TUNUS', 'TUVALU', 'TÜRKİYE', 'TÜRKMENİSTAN', 'UGANDA', 'UKRAYNA', 'UMMAN', 'URUGUAY',
    'ÜRDÜN', 'VANUATU', 'VATİKAN', 'VENEZUELA', 'VİETNAM', 'YEMEN', 'YENİ ZELANDA', 'YEŞİL BURUN',
    'YUNANİSTAN', 'ZAMBİYA', 'ZİMBABVE'
]);

const validationCache = new Map();
const aiDecisionCache = new Map();

function generateRoomCode() {
    let code;
    do {
        code = Math.random().toString(36).substring(2, 7).toUpperCase();
    } while (rooms[code]);
    return code;
}

function normalizeTr(text) {
    if (!text || typeof text !== 'string') return '';
    return text
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/[âÂ]/g, 'A')
        .replace(/[îÎ]/g, 'İ')
        .replace(/[ûÛ]/g, 'U')
        .replace(/i/g, 'İ')
        .replace(/ı/g, 'I')
        .replace(/ş/g, 'Ş')
        .replace(/ğ/g, 'Ğ')
        .replace(/ü/g, 'Ü')
        .replace(/ö/g, 'Ö')
        .replace(/ç/g, 'Ç')
        .toUpperCase();
}

function lowerTr(text) {
    if (!text || typeof text !== 'string') return '';
    return text
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/Â/g, 'â')
        .replace(/Î/g, 'î')
        .replace(/Û/g, 'û')
        .replace(/İ/g, 'i')
        .replace(/I/g, 'ı')
        .replace(/Ş/g, 'ş')
        .replace(/Ğ/g, 'ğ')
        .replace(/Ü/g, 'ü')
        .replace(/Ö/g, 'ö')
        .replace(/Ç/g, 'ç')
        .toLowerCase();
}

function isPlausibleTurkishWord(normWord) {
    if (!normWord || normWord.length < 2) return false;
    if (!/^[ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ0-9\s'-]+$/.test(normWord)) return false;
    if (/(.)\1\1/.test(normWord)) return false;
    if (!/[AEIİOÖUÜ]/.test(normWord)) return false;
    return true;
}

async function checkTdkWord(word) {
    const query = lowerTr(word);
    if (!query) return false;
    if (validationCache.has(query)) return validationCache.get(query);

    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);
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

async function judgeWithGemini(itemsToJudge) {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
        console.warn('UYARI: GEMINI_API_KEY ortam değişkeni tanımlı değil! Yedek sisteme geçiliyor.');
        return null;
    }
    if (itemsToJudge.length === 0) return null;

    const promptPayload = itemsToJudge.map((item, idx) => ({
        id: idx,
        kategori: item.category,
        cevap: item.rawWord
    }));

    const systemPrompt = `Sen adil, titiz ve Türkçe diline hakim bir "İsim Şehir" oyunu başhakemisin.
Sana verilen JSON listesindeki her bir cevabın, belirtilen kategoriye gerçek ve anlamlı biçimde ait olup olmadığını denetle.
Kurallar:
- "İsim": Gerçek insan isimleri (İsmail, İbrahim, Ayşe, Mehmet vb.) geçerlidir. Eşya, şehir veya hayvan adı olan ama insan ismi olmayan kelimeleri (ör. Bolu, Masa) kesinlikle false yap.
- "Şehir": Türkiye illeri veya dünyadaki gerçek şehir/başkent adları geçerlidir.
- "Ülke": Gerçek ülke adları geçerlidir.
- "Hayvan": Gerçek hayvan türleri (Kutup Ayısı, İguana, Serçe vb.) geçerlidir.
- "Bitki": Çiçek, ağaç, sebze, meyve veya bitki adları geçerlidir (sayıları veya sıfatları false yap).
- "Eşya": Günlük nesne, alet, mobilya veya cihaz adları geçerlidir (insan isimlerini veya sıfatları false yap).
- "Yemek": Türk veya dünya mutfağına ait yemek, tatlı, çorba adları (İskender, Ali Nazik, Mantı vb.) geçerlidir.
- "Film / Dizi": Gerçek sinema filmi, dizi veya çizgi film adları geçerlidir.
- "Meslek": Gerçek meslek veya unvan adları geçerlidir.
- Uydurma kelimeleri, anlamsız harf dizilerini veya yanlış kategoriye yazılmış kelimeleri kesinlikle false yap.

Sadece şu JSON formatında yanıt ver:
{"results": [{"id": 0, "valid": true}, {"id": 1, "valid": false}]}`;

    // Önce gemini-2.0-flash, başarısız olursa gemini-2.5-flash dener
    const models = ['gemini-2.0-flash', 'gemini-2.5-flash'];

    for (const modelName of models) {
        try {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 7000);

            const response = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
                {
                    method: 'POST',
                    signal: controller.signal,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{
                            parts: [{ text: `${systemPrompt}\n\nDenetlenecek Cevaplar:\n${JSON.stringify(promptPayload)}` }]
                        }],
                        generationConfig: {
                            temperature: 0.1,
                            responseMimeType: 'application/json'
                        }
                    })
                }
            );
            clearTimeout(timeout);

            if (!response.ok) {
                const errBody = await response.text();
                console.error(`Gemini (${modelName}) HTTP Hatası:`, response.status, errBody);
                continue;
            }

            const data = await response.json();
            const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (!text) continue;

            const parsed = JSON.parse(text);
            const decisionMap = new Map();
            if (Array.isArray(parsed.results)) {
                parsed.results.forEach(r => {
                    const original = itemsToJudge[r.id];
                    if (original) {
                        const cacheKey = `${original.category}::${original.normWord}`;
                        const isValid = Boolean(r.valid);
                        aiDecisionCache.set(cacheKey, isValid);
                        decisionMap.set(cacheKey, isValid);
                    }
                });
            }
            console.log(`Gemini (${modelName}) hakem kararı başarıyla uygulandı (${decisionMap.size} kelime).`);
            return decisionMap;
        } catch (err) {
            console.error(`Gemini (${modelName}) Bağlantı Hatası:`, err.message);
        }
    }

    return null;
}

async function fallbackValidate(category, normWord) {
    if (category === 'Şehir') {
        return TURKISH_CITIES.has(normWord);
    }
    if (category === 'Ülke') {
        return WORLD_COUNTRIES.has(normWord);
    }
    if (category === 'İsim' || category === 'Film / Dizi' || category === 'Yemek') {
        return normWord.length >= 3;
    }
    const fullMatch = await checkTdkWord(normWord);
    if (fullMatch) return true;

    const parts = normWord.split(' ').filter(p => p.length >= 2);
    if (parts.length > 1) {
        for (const part of parts) {
            if (await checkTdkWord(part)) return true;
        }
    }
    return false;
}

async function runAutoValidation(room) {
    const targetLetter = normalizeTr(room.currentLetter);
    room.autoValidation = {};
    const pendingForGemini = [];

    room.players.forEach(p => {
        room.autoValidation[p.id] = {};
        room.activeCategories.forEach(cat => {
            const rawWord = ((room.answers[p.id] && room.answers[p.id][cat]) || '').trim();
            const normWord = normalizeTr(rawWord);

            if (!normWord) {
                room.autoValidation[p.id][cat] = { valid: false, reason: 'empty' };
                return;
            }
            if (!normWord.startsWith(targetLetter)) {
                room.autoValidation[p.id][cat] = { valid: false, reason: 'wrong_letter' };
                return;
            }
            if (!isPlausibleTurkishWord(normWord)) {
                room.autoValidation[p.id][cat] = { valid: false, reason: 'invalid' };
                return;
            }

            if (cat === 'Şehir' && TURKISH_CITIES.has(normWord)) {
                room.autoValidation[p.id][cat] = { valid: true, reason: 'valid' };
                return;
            }
            if (cat === 'Ülke') {
                room.autoValidation[p.id][cat] = WORLD_COUNTRIES.has(normWord)
                    ? { valid: true, reason: 'valid' }
                    : { valid: false, reason: 'invalid' };
                return;
            }

            const cacheKey = `${cat}::${normWord}`;
            if (aiDecisionCache.has(cacheKey)) {
                const cachedValid = aiDecisionCache.get(cacheKey);
                room.autoValidation[p.id][cat] = {
                    valid: cachedValid,
                    reason: cachedValid ? 'valid' : 'invalid'
                };
                return;
            }

            pendingForGemini.push({
                playerId: p.id,
                category: cat,
                rawWord,
                normWord,
                cacheKey
            });
        });
    });

    if (pendingForGemini.length > 0) {
        const uniqueMap = new Map();
        pendingForGemini.forEach(item => {
            if (!uniqueMap.has(item.cacheKey)) uniqueMap.set(item.cacheKey, item);
        });
        const uniqueItems = Array.from(uniqueMap.values());

        const aiResults = await judgeWithGemini(uniqueItems);

        for (const item of pendingForGemini) {
            let isValid = false;
            if (aiResults && aiResults.has(item.cacheKey)) {
                isValid = aiResults.get(item.cacheKey);
            } else {
                isValid = await fallbackValidate(item.category, item.normWord);
            }
            room.autoValidation[item.playerId][item.category] = {
                valid: isValid,
                reason: isValid ? 'valid' : 'invalid'
            };
        }
    }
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

        const totalValidInCategory = Object.values(wordCounts).reduce((sum, count) => sum + count, 0);

        room.players.forEach(p => {
            const item = evaluation[p.id].items[cat];
            if (item.status === 'valid') {
                if (totalValidInCategory === 1) {
                    item.points = 20;
                } else {
                    item.points = wordCounts[item.normWord] === 1 ? 10 : 5;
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
