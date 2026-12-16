/**
 * =========================================================================
 * PENGURUSAN KEADAAN (STATE) & KONSTANTA BAHASA MELAYU
 * =========================================================================
 */
const NAMA_HARI = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
const NAMA_BULAN_MASIHI = [
    'Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun',
    'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'
];
const NAMA_BULAN_HIJRAH = [
    'Muharam', 'Safar', 'Rabiulawal', 'Rabiulakhir',
    'Jamadilawal', 'Jamadilakhir', 'Rejab', 'Syaaban',
    'Ramadan', 'Syawal', 'Zulkaedah', 'Zulhijjah'
];

// Keadaan utama aplikasi
const appState = {
    use24Hour: false,
    hijriOffset: 0, // Pelarasan manual +/- hari Hijrah jika perlu
    startDateStr: formatDateKey(new Date()), // Format YYYY-MM-DD
    completedDates: new Set(), // Set tarikh 'YYYY-MM-DD' yang ditanda selesai
    viewYear: new Date().getFullYear(),
    viewMonth: new Date().getMonth(),
    lastDateKey: formatDateKey(new Date()), // Untuk mengesan pertukaran tengah malam
    goalMode: 'forever', // 'months' atau 'forever'
    goalMonths: 1, // Bilangan bulan sasaran jika goalMode === 'months'
    hasChosenGoal: false // Sama ada pengguna sudah memilih sasaran tempoh
};

// Keadaan sementara untuk pilihan dalam modal matlamat
const modalDraft = {
    mode: 'forever',
    months: 1
};

// Cache penukaran Hijrah supaya pengiraan streak & kemajuan pantas
const hijriCache = new Map();
let cachedHijriFormatter = null;
let hijriFormatterChecked = false;

/**
 * =========================================================================
 * FUNGSI UTILITI TARIKH & PENYIMPANAN TEMPATAN (LOCALSTORAGE)
 * =========================================================================
 */

// Menukar objek Date kepada kunci string 'YYYY-MM-DD' mengikut masa tempatan
function formatDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

// Menukar kunci 'YYYY-MM-DD' kepada objek Date tengah hari (elak isu DST)
function parseDateKey(dateKey) {
    const parts = dateKey.split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
}

// Mengira perbezaan hari tepat antara dua kunci tarikh
function diffDays(dateKeyA, dateKeyB) {
    const dA = parseDateKey(dateKeyA);
    const dB = parseDateKey(dateKeyB);
    const msPerDay = 24 * 60 * 60 * 1000;
    return Math.round((dA - dB) / msPerDay);
}

// Menambah bilangan hari kepada kunci tarikh 'YYYY-MM-DD'
function addDaysToDateKey(dateKey, days) {
    const d = parseDateKey(dateKey);
    d.setDate(d.getDate() + days);
    return formatDateKey(d);
}

// Menambah bilangan bulan kepada tarikh mula dan mengembalikan tarikh akhir inklusif
function addMonthsInclusiveEndKey(startDateKey, months) {
    const start = parseDateKey(startDateKey);
    const targetMonth = start.getMonth() + months;
    const end = new Date(start.getFullYear(), targetMonth, start.getDate(), 12, 0, 0);

    // Elak limpahan hari bagi bulan lebih pendek (cth: 31 Jan + 1 bulan)
    if (end.getDate() !== start.getDate()) {
        end.setDate(0);
    }

    // Tolak 1 hari supaya tempoh tepat secara inklusif (cth: 15 Dis - 14 Jan = 1 bulan)
    end.setDate(end.getDate() - 1);
    return formatDateKey(end);
}

// Mengembalikan kunci tarikh tamat sasaran, atau null jika mod Selamanya
function getGoalEndDateKey() {
    if (appState.goalMode !== 'months') return null;
    const safeMonths = Math.max(1, Math.min(60, Number(appState.goalMonths) || 1));
    return addMonthsInclusiveEndKey(appState.startDateStr, safeMonths);
}

// Memuatkan tetapan tersimpan daripada localStorage dengan pengendalian ralat
function loadState() {
    try {
        const savedStart = localStorage.getItem('pnd_startDate');
        if (savedStart && /^\d{4}-\d{2}-\d{2}$/.test(savedStart)) {
            appState.startDateStr = savedStart;
        }

        const savedCompleted = localStorage.getItem('pnd_completedDates');
        if (savedCompleted) {
            const parsed = JSON.parse(savedCompleted);
            if (Array.isArray(parsed)) {
                appState.completedDates = new Set(parsed);
            }
        }

        const savedFormat = localStorage.getItem('pnd_use24Hour');
        if (savedFormat !== null) {
            appState.use24Hour = savedFormat === 'true';
        }

        const savedOffset = localStorage.getItem('pnd_hijriOffset');
        if (savedOffset !== null && !isNaN(Number(savedOffset))) {
            appState.hijriOffset = Math.max(-2, Math.min(2, Number(savedOffset)));
        }

        const savedGoalMode = localStorage.getItem('pnd_goalMode');
        if (savedGoalMode === 'months' || savedGoalMode === 'forever') {
            appState.goalMode = savedGoalMode;
        }

        const savedGoalMonths = localStorage.getItem('pnd_goalMonths');
        if (savedGoalMonths !== null && !isNaN(Number(savedGoalMonths))) {
            appState.goalMonths = Math.max(1, Math.min(60, Math.round(Number(savedGoalMonths))));
        }

        const savedHasChosen = localStorage.getItem('pnd_hasChosenGoal');
        if (savedHasChosen === 'true') {
            appState.hasChosenGoal = true;
        }
    } catch (err) {
        console.warn('Tidak dapat membaca localStorage:', err);
    }
}

// Menyimpan tetapan ke localStorage dengan pengendalian ralat
function saveState() {
    try {
        localStorage.setItem('pnd_startDate', appState.startDateStr);
        localStorage.setItem('pnd_completedDates', JSON.stringify(Array.from(appState.completedDates)));
        localStorage.setItem('pnd_use24Hour', String(appState.use24Hour));
        localStorage.setItem('pnd_hijriOffset', String(appState.hijriOffset));
        localStorage.setItem('pnd_goalMode', appState.goalMode);
        localStorage.setItem('pnd_goalMonths', String(appState.goalMonths));
        localStorage.setItem('pnd_hasChosenGoal', String(appState.hasChosenGoal));
    } catch (err) {
        console.warn('Tidak dapat menyimpan ke localStorage:', err);
    }
}

/**
 * =========================================================================
 * PENGIRAAN TARIKH HIJRAH & SEMAKAN HARI DIHARAMKAN PUASA
 * =========================================================================
 */

// Algoritma sandaran penukaran Masihi ke Hijrah (Kuwaiti)
function fallbackKuwaitiHijri(date) {
    let day = date.getDate();
    let month = date.getMonth();
    let year = date.getFullYear();
    let m = month + 1;
    let y = year;

    if (m < 3) {
        y -= 1;
        m += 12;
    }

    const a = Math.floor(y / 100);
    const b = 2 - a + Math.floor(a / 4);
    const jd = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524;
    let z = jd - 1948440 + 10632;
    const n = Math.floor((z - 1) / 10631);
    z = z - 10631 * n + 354;
    const j =
        Math.floor((10985 - z) / 5316) * Math.floor((50 * z) / 17719) +
        Math.floor(z / 5670) * Math.floor((43 * z) / 15238);
    z =
        z -
        Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
        Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
        29;
    const hMonth = Math.floor((24 * z) / 709);
    const hDay = z - Math.floor((709 * hMonth) / 24);
    const hYear = 30 * n + j - 30;
    const safeMonth = Math.max(1, Math.min(12, hMonth));

    return {
        day: hDay,
        month: safeMonth,
        year: hYear,
        formatted: `${hDay} ${NAMA_BULAN_HIJRAH[safeMonth - 1]} ${hYear} H`
    };
}

// Menyemak sama ada tarikh jatuh pada hari diharamkan berpuasa
function checkForbiddenFastingDay(hijriInfo) {
    // 1 Syawal (Bulan 10, Hari 1) — Aidilfitri
    if (hijriInfo.month === 10 && hijriInfo.day === 1) {
        return 'Hari Raya Aidilfitri (Diharamkan Puasa)';
    }
    // 10 Zulhijjah (Bulan 12, Hari 10) — Aidiladha
    if (hijriInfo.month === 12 && hijriInfo.day === 10) {
        return 'Hari Raya Aidiladha (Diharamkan Puasa)';
    }
    // 11, 12, 13 Zulhijjah — Hari Tasyrik
    if (hijriInfo.month === 12 && hijriInfo.day >= 11 && hijriInfo.day <= 13) {
        return 'Hari Tasyrik (Diharamkan Puasa)';
    }
    return null;
}

// Mendapatkan objek { day, month, year, formatted } dalam kalendar Hijrah (dengan cache)
function getHijriDateInfo(dateObj) {
    const cacheKey = `${formatDateKey(dateObj)}_${appState.hijriOffset}`;
    if (hijriCache.has(cacheKey)) {
        return hijriCache.get(cacheKey);
    }

    // Laraskan tarikh mengikut offset pengguna jika ada
    const adjusted = new Date(dateObj.getTime());
    adjusted.setDate(adjusted.getDate() + appState.hijriOffset);

    // Inisialisasi Intl formatter sekali sahaja untuk prestasi optimum
    if (!hijriFormatterChecked) {
        hijriFormatterChecked = true;
        const localesToTry = ['en-u-ca-islamic-umalqura', 'en-u-ca-islamic'];
        for (const loc of localesToTry) {
            try {
                const fmt = new Intl.DateTimeFormat(loc, {
                    day: 'numeric',
                    month: 'numeric',
                    year: 'numeric'
                });
                const testParts = fmt.formatToParts(adjusted);
                if (testParts.some(p => p.type === 'month')) {
                    cachedHijriFormatter = fmt;
                    break;
                }
            } catch (e) {
                // Teruskan ke lokal seterusnya
            }
        }
    }

    let result = null;
    if (cachedHijriFormatter) {
        try {
            const parts = cachedHijriFormatter.formatToParts(adjusted);
            const dayPart = parts.find(p => p.type === 'day');
            const monthPart = parts.find(p => p.type === 'month');
            const yearPart = parts.find(p => p.type === 'year');

            if (dayPart && monthPart && yearPart) {
                const day = parseInt(dayPart.value, 10);
                const month = parseInt(monthPart.value, 10);
                const year = parseInt(yearPart.value.replace(/\D/g, ''), 10);

                if (!isNaN(day) && !isNaN(month) && month >= 1 && month <= 12 && !isNaN(year)) {
                    result = {
                        day,
                        month,
                        year,
                        formatted: `${day} ${NAMA_BULAN_HIJRAH[month - 1]} ${year} H`
                    };
                }
            }
        } catch (e) {
            result = null;
        }
    }

    // Sandaran algoritma Kuwaiti sekiranya Intl tidak menyokong kalendar Islam
    if (!result) {
        result = fallbackKuwaitiHijri(adjusted);
    }

    hijriCache.set(cacheKey, result);
    return result;
}

// Menentukan status Puasa Nabi Daud untuk suatu tarikh ('puasa', 'berbuka', 'haram', 'sebelum', atau 'selepas')
function getFastingDayStatus(dateKey) {
    const dateObj = parseDateKey(dateKey);
    const hijri = getHijriDateInfo(dateObj);
    const forbiddenReason = checkForbiddenFastingDay(hijri);

    if (forbiddenReason) {
        return { type: 'haram', reason: forbiddenReason, hijri };
    }

    const delta = diffDays(dateKey, appState.startDateStr);
    if (delta < 0) {
        return { type: 'sebelum', reason: 'Sebelum tarikh mula', hijri };
    }

    // Semak jika melepasi tempoh sasaran (untuk mod tempoh bulan)
    const goalEndKey = getGoalEndDateKey();
    if (goalEndKey && diffDays(dateKey, goalEndKey) > 0) {
        return { type: 'selepas', reason: 'Melepasi tempoh sasaran', hijri };
    }

    // Hari genap (0, 2, 4...) = Hari Puasa; Hari ganjil (1, 3, 5...) = Hari Berbuka
    if (delta % 2 === 0) {
        return { type: 'puasa', reason: 'Hari Puasa Nabi Daud', hijri };
    } else {
        return { type: 'berbuka', reason: 'Hari Berbuka', hijri };
    }
}

/**
 * =========================================================================
 * PENGIRAAN STREAK & KEMAJUAN MATLAMAT TEMPOH PUASA
 * =========================================================================
 */
function calculateStreakStats() {
    const todayKey = formatDateKey(new Date());
    const goalEndKey = getGoalEndDateKey();

    // Had tarikh akhir untuk pengiraan streak semasa
    let scanEndKey = todayKey;
    if (goalEndKey && diffDays(goalEndKey, scanEndKey) < 0) {
        scanEndKey = goalEndKey;
    }

    // Tentukan tarikh maksimum untuk rekod streak terbaik
    let bestScanEndKey = scanEndKey;
    appState.completedDates.forEach(dKey => {
        if (diffDays(dKey, bestScanEndKey) > 0 && (!goalEndKey || diffDays(dKey, goalEndKey) <= 0)) {
            bestScanEndKey = dKey;
        }
    });

    const totalDaysToScan = diffDays(bestScanEndKey, appState.startDateStr);
    if (totalDaysToScan < 0) {
        return { currentStreak: 0, bestStreak: 0, isTodayPendingFasting: false };
    }

    // Had keselamatan supaya tidak mengimbas lebih daripada 10 tahun
    const safeMaxSpan = Math.min(totalDaysToScan, 3650);
    const scanStartKey =
        totalDaysToScan > 3650
            ? addDaysToDateKey(bestScanEndKey, -safeMaxSpan)
            : appState.startDateStr;

    // Kumpulkan senarai semua hari jadual puasa yang sah dari mula hingga hujung
    const validFastingDays = [];
    const spanDays = diffDays(bestScanEndKey, scanStartKey);
    for (let i = 0; i <= spanDays; i++) {
        const key = addDaysToDateKey(scanStartKey, i);
        const st = getFastingDayStatus(key);
        if (st.type === 'puasa') {
            validFastingDays.push(key);
        }
    }

    // Kira Streak Terbaik (rekod berturut-turut paling panjang)
    let bestStreak = 0;
    let running = 0;
    for (const key of validFastingDays) {
        if (appState.completedDates.has(key)) {
            running += 1;
            if (running > bestStreak) bestStreak = running;
        } else {
            running = 0;
        }
    }

    // Kira Streak Semasa (berdasarkan hari puasa sehingga scanEndKey)
    const fastingUpToToday = validFastingDays.filter(k => diffDays(k, scanEndKey) <= 0);
    let currentStreak = 0;
    let isTodayPendingFasting = false;

    if (fastingUpToToday.length > 0) {
        let idx = fastingUpToToday.length - 1;
        const latestFastingKey = fastingUpToToday[idx];

        // Jika hari ini ialah hari puasa tetapi belum ditanda selesai, kekalkan streak dari hari puasa sebelumnya
        if (latestFastingKey === todayKey && !appState.completedDates.has(todayKey)) {
            isTodayPendingFasting = true;
            idx -= 1;
        }

        while (idx >= 0 && appState.completedDates.has(fastingUpToToday[idx])) {
            currentStreak += 1;
            idx -= 1;
        }
    }

    return { currentStreak, bestStreak, isTodayPendingFasting };
}

function calculateGoalProgress() {
    if (appState.goalMode !== 'months') {
        return {
            isForever: true,
            totalTargetFastingDays: 0,
            completedInTarget: appState.completedDates.size,
            percentage: 0,
            endDateKey: null
        };
    }

    const endDateKey = getGoalEndDateKey();
    const span = diffDays(endDateKey, appState.startDateStr);
    let totalTargetFastingDays = 0;
    let completedInTarget = 0;

    if (span >= 0) {
        const safeSpan = Math.min(span, 2000);
        for (let i = 0; i <= safeSpan; i++) {
            const key = addDaysToDateKey(appState.startDateStr, i);
            const st = getFastingDayStatus(key);
            if (st.type === 'puasa') {
                totalTargetFastingDays += 1;
                if (appState.completedDates.has(key)) {
                    completedInTarget += 1;
                }
            }
        }
    }

    const percentage =
        totalTargetFastingDays > 0
            ? Math.min(100, Math.round((completedInTarget / totalTargetFastingDays) * 100))
            : 0;

    return {
        isForever: false,
        totalTargetFastingDays,
        completedInTarget,
        percentage,
        endDateKey
    };
}

// Kemas kini UI Streak, Matlamat Tempoh & Butang Pantas Hero
function updateStreakAndGoalUI() {
    const streakStats = calculateStreakStats();
    const goalProgress = calculateGoalProgress();

    // Paparan Streak
    document.getElementById('current-streak-count').textContent = streakStats.currentStreak;
    document.getElementById('best-streak-count').textContent = streakStats.bestStreak;
    document.getElementById('hero-streak-pill').textContent = `${streakStats.currentStreak} Puasa`;

    const streakMsgEl = document.getElementById('streak-status-msg');
    if (streakStats.currentStreak === 0 && !streakStats.isTodayPendingFasting) {
        streakMsgEl.textContent = 'Tanda hari puasa untuk mula streak!';
    } else if (streakStats.isTodayPendingFasting && streakStats.currentStreak > 0) {
        streakMsgEl.textContent = 'Tanda hari ini untuk sambung streak!';
    } else if (streakStats.isTodayPendingFasting) {
        streakMsgEl.textContent = 'Hari ini hari puasa — mulakan streak!';
    } else if (streakStats.currentStreak >= 10) {
        streakMsgEl.textContent = 'Masya-Allah! Istiqamah yang luar biasa!';
    } else if (streakStats.currentStreak >= 3) {
        streakMsgEl.textContent = 'Hebat! Teruskan rentak istiqamah anda.';
    } else {
        streakMsgEl.textContent = 'Permulaan yang baik! Teruskan!';
    }

    // Paparan Kad Matlamat Tempoh
    const goalTitleEl = document.getElementById('goal-title');
    const goalSubEl = document.getElementById('goal-subtitle');
    const progressWrap = document.getElementById('goal-progress-wrap');
    const foreverNote = document.getElementById('goal-forever-note');
    const goalIcon = document.getElementById('goal-card-icon');

    if (goalProgress.isForever) {
        goalTitleEl.textContent = 'Selamanya (Istiqamah)';
        goalSubEl.textContent = 'Amalan berterusan tanpa had tarikh tamat';
        progressWrap.classList.add('hidden');
        foreverNote.classList.remove('hidden');
        goalIcon.innerHTML = `<path stroke-linecap="round" stroke-linejoin="round" d="M18.178 8c5.096 0 5.096 8 0 8-5.095 0-7.133-8-12.739-8-4.585 0-4.585 8 0 8 5.606 0 7.644-8 12.74-8z"/>`;
    } else {
        const endObj = parseDateKey(goalProgress.endDateKey);
        const endFormatted = `${endObj.getDate()} ${NAMA_BULAN_MASIHI[endObj.getMonth()]} ${endObj.getFullYear()}`;
        goalTitleEl.textContent = `Sasaran ${appState.goalMonths} Bulan`;
        goalSubEl.textContent = `Tamat pada ${endFormatted}`;
        progressWrap.classList.remove('hidden');
        foreverNote.classList.add('hidden');
        goalIcon.innerHTML = `<path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>`;

        document.getElementById('goal-progress-text').textContent = `${goalProgress.completedInTarget} / ${goalProgress.totalTargetFastingDays} hari puasa`;
        document.getElementById('goal-progress-pct').textContent = `${goalProgress.percentage}%`;
        document.getElementById('goal-progress-bar').style.width = `${goalProgress.percentage}%`;
    }

    // Paparan Butang Tanda Pantas Hari Ini di Hero
    const todayKey = formatDateKey(new Date());
    const todayStatus = getFastingDayStatus(todayKey);
    const quickWrap = document.getElementById('hero-quick-checkin-wrap');
    const quickBtn = document.getElementById('hero-quick-checkin-btn');
    const quickLabel = document.getElementById('hero-quick-checkin-label');

    if (todayStatus.type === 'puasa') {
        quickWrap.classList.remove('hidden');
        const isDoneToday = appState.completedDates.has(todayKey);
        if (isDoneToday) {
            quickBtn.className = 'inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-pink-100 hover:bg-pink-200 text-rose-800 border border-rose-300 text-sm font-bold transition-all';
            quickLabel.textContent = '✓ Puasa Hari Ini Selesai (Ketik untuk batal)';
        } else {
            quickBtn.className = 'inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white text-sm font-bold shadow-md shadow-rose-300/60 transition-all';
            quickLabel.textContent = 'Tanda Puasa Hari Ini Selesai';
        }
    } else {
        quickWrap.classList.add('hidden');
    }
}

/**
 * =========================================================================
 * PENGURUSAN MODAL MATLAMAT TEMPOH PUASA
 * =========================================================================
 */
function syncGoalModalUI() {
    const presetBtns = document.querySelectorAll('.goal-preset-btn');
    const customInput = document.getElementById('custom-months-input');
    const foreverBtn = document.getElementById('goal-forever-btn');
    const foreverCheck = document.getElementById('goal-forever-check');
    const previewEl = document.getElementById('modal-selection-preview');

    presetBtns.forEach(btn => {
        const m = Number(btn.getAttribute('data-preset-months'));
        const isActive = modalDraft.mode === 'months' && modalDraft.months === m;
        if (isActive) {
            btn.className = 'goal-preset-btn px-3 py-3 rounded-2xl border-2 border-rose-500 bg-rose-500 text-white text-sm font-bold shadow-md shadow-rose-200 transition-all';
        } else {
            btn.className = 'goal-preset-btn px-3 py-3 rounded-2xl border border-pink-200 bg-white hover:bg-pink-100/70 text-sm font-bold text-rose-900 transition-all';
        }
    });

    if (modalDraft.mode === 'months') {
        customInput.value = modalDraft.months;
        foreverBtn.className = 'w-full p-4 rounded-2xl border-2 border-pink-200 bg-white hover:bg-pink-50 text-left flex items-center justify-between gap-3 transition-all';
        foreverCheck.className = 'w-6 h-6 rounded-full border-2 border-pink-300 flex items-center justify-center text-white text-xs font-bold shrink-0';
        foreverCheck.textContent = '';

        const endPreviewKey = addMonthsInclusiveEndKey(appState.startDateStr, modalDraft.months);
        const endPreviewObj = parseDateKey(endPreviewKey);
        previewEl.textContent = `Pilihan semasa: Cuba ${modalDraft.months} bulan (sehingga ${endPreviewObj.getDate()} ${NAMA_BULAN_MASIHI[endPreviewObj.getMonth()]} ${endPreviewObj.getFullYear()})`;
    } else {
        customInput.value = '';
        foreverBtn.className = 'w-full p-4 rounded-2xl border-2 border-rose-500 bg-pink-100/70 text-left flex items-center justify-between gap-3 shadow-sm transition-all';
        foreverCheck.className = 'w-6 h-6 rounded-full bg-rose-500 border-2 border-rose-500 flex items-center justify-center text-white text-xs font-bold shrink-0';
        foreverCheck.textContent = '✓';
        previewEl.textContent = 'Pilihan semasa: Selamanya (Istiqamah sepanjang hayat)';
    }
}

function openGoalModal() {
    modalDraft.mode = appState.goalMode;
    modalDraft.months = appState.goalMonths;
    syncGoalModalUI();
    document.getElementById('goal-modal').classList.remove('hidden');
}

function closeGoalModal() {
    document.getElementById('goal-modal').classList.add('hidden');
}

/**
 * =========================================================================
 * JAM & TARIKH SEMASA SECARA LANGSUNG (REAL-TIME CLOCK)
 * =========================================================================
 */
function updateLiveClock() {
    const now = new Date();
    const hours24 = now.getHours();
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');

    // Paparan Jam
    const clockEl = document.getElementById('live-clock');
    const periodZoneEl = document.getElementById('live-period-zone');
    const timeZoneName = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Masa Tempatan';

    if (appState.use24Hour) {
        const hh = String(hours24).padStart(2, '0');
        clockEl.textContent = `${hh}:${minutes}:${seconds}`;
        periodZoneEl.textContent = `Format 24-Jam • ${timeZoneName}`;
    } else {
        const isPM = hours24 >= 12;
        const hours12 = hours24 % 12 || 12;
        const hh = String(hours12).padStart(2, '0');
        const ampmMalay = isPM ? 'PTG / MLM' : 'PG';
        const ampmShort = isPM ? 'PM' : 'AM';
        clockEl.textContent = `${hh}:${minutes}:${seconds} ${ampmShort}`;
        periodZoneEl.textContent = `${ampmMalay} • ${timeZoneName}`;
    }

    // Paparan Hari & Tarikh Masihi
    const dayName = NAMA_HARI[now.getDay()];
    const gregorianStr = `${now.getDate()} ${NAMA_BULAN_MASIHI[now.getMonth()]} ${now.getFullYear()}`;
    document.getElementById('live-day-name').textContent = dayName;
    document.getElementById('live-gregorian-date').textContent = gregorianStr;

    // Paparan Tarikh Hijrah
    const hijriInfo = getHijriDateInfo(now);
    document.getElementById('live-hijri-date').textContent = hijriInfo.formatted;

    const offsetLabel = document.getElementById('hijri-offset-label');
    if (appState.hijriOffset === 0) {
        offsetLabel.textContent = 'Anggaran takwim Hijrah';
    } else {
        const sign = appState.hijriOffset > 0 ? '+' : '';
        offsetLabel.textContent = `Dilaras manual (${sign}${appState.hijriOffset} hari)`;
    }

    // Ucapan kontekstual mengikut waktu semasa
    const greetingEl = document.getElementById('time-greeting');
    if (hours24 >= 3 && hours24 < 6) {
        greetingEl.textContent = 'Waktu sesuai untuk bersahur & berniat puasa.';
    } else if (hours24 >= 6 && hours24 < 12) {
        greetingEl.textContent = 'Selamat pagi! Semoga hari anda diberkati.';
    } else if (hours24 >= 12 && hours24 < 18) {
        greetingEl.textContent = 'Teruskan semangat & kekal tenang sepanjang petang.';
    } else if (hours24 >= 18 && hours24 < 20) {
        greetingEl.textContent = 'Menghampiri atau sedang waktu berbuka (Maghrib).';
    } else {
        greetingEl.textContent = 'Selamat malam. Jangan lupa berniat jika berpuasa esok.';
    }

    // Semakan amaran hari diharamkan puasa
    const forbiddenToday = checkForbiddenFastingDay(hijriInfo);
    const warningBadge = document.getElementById('hijri-warning-badge');
    if (forbiddenToday) {
        warningBadge.classList.remove('hidden');
        warningBadge.textContent = forbiddenToday;
    } else {
        warningBadge.classList.add('hidden');
    }

    // Kemas kini status Hero & kalendar jika hari bertukar (melepasi 12 tengah malam)
    const currentKey = formatDateKey(now);
    if (currentKey !== appState.lastDateKey) {
        appState.lastDateKey = currentKey;
        updateHeroStatus();
        updateStreakAndGoalUI();
        renderCalendar();
    }
}

// Kemas kini lencana status puasa hari ini di bahagian Hero
function updateHeroStatus() {
    const todayKey = formatDateKey(new Date());
    const status = getFastingDayStatus(todayKey);
    const textEl = document.getElementById('hero-status-text');
    const iconEl = document.getElementById('hero-status-icon');
    const cardEl = document.getElementById('hero-status-card');

    if (status.type === 'puasa') {
        const isDone = appState.completedDates.has(todayKey);
        textEl.textContent = isDone ? 'HARI PUASA (Ditanda Selesai)' : 'HARI INI: HARI PUASA';
        cardEl.className = 'inline-flex flex-wrap items-center justify-center lg:justify-start gap-3 px-4 py-3 rounded-2xl bg-pink-100/90 border border-rose-300';
        iconEl.className = 'w-9 h-9 rounded-xl bg-rose-500 flex items-center justify-center text-white shadow-sm';
        iconEl.innerHTML = `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>`;
    } else if (status.type === 'berbuka') {
        textEl.textContent = 'HARI INI: HARI BERBUKA (Rehat)';
        cardEl.className = 'inline-flex flex-wrap items-center justify-center lg:justify-start gap-3 px-4 py-3 rounded-2xl bg-white/90 border border-pink-200';
        iconEl.className = 'w-9 h-9 rounded-xl bg-pink-100 flex items-center justify-center text-rose-600';
        iconEl.innerHTML = `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><path stroke-linecap="round" d="M12 1v2m0 18v2M4.22 4.22l1.42 1.42m12.72 12.72l1.42 1.42M1 12h2m18 0h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>`;
    } else if (status.type === 'haram') {
        textEl.textContent = status.reason;
        cardEl.className = 'inline-flex flex-wrap items-center justify-center lg:justify-start gap-3 px-4 py-3 rounded-2xl bg-amber-50 border border-amber-300';
        iconEl.className = 'w-9 h-9 rounded-xl bg-amber-200 flex items-center justify-center text-amber-800';
        iconEl.innerHTML = `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>`;
    } else if (status.type === 'selepas') {
        textEl.textContent = 'Tempoh sasaran selesai! Tahniah!';
        cardEl.className = 'inline-flex flex-wrap items-center justify-center lg:justify-start gap-3 px-4 py-3 rounded-2xl bg-pink-100/90 border border-pink-300';
        iconEl.className = 'w-9 h-9 rounded-xl bg-rose-500 flex items-center justify-center text-white';
        iconEl.innerHTML = `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`;
    } else {
        const startObj = parseDateKey(appState.startDateStr);
        textEl.textContent = `Jadual bermula pada ${startObj.getDate()} ${NAMA_BULAN_MASIHI[startObj.getMonth()]}`;
        cardEl.className = 'inline-flex flex-wrap items-center justify-center lg:justify-start gap-3 px-4 py-3 rounded-2xl bg-pink-50 border border-pink-200';
        iconEl.className = 'w-9 h-9 rounded-xl bg-pink-200/80 flex items-center justify-center text-rose-700';
        iconEl.innerHTML = `<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;
    }
}

/**
 * =========================================================================
 * PENJANAAN KALENDAR INTERAKTIF PUASA NABI DAUD
 * =========================================================================
 */
function renderCalendar() {
    const grid = document.getElementById('calendar-grid');
    const monthLabel = document.getElementById('calendar-month-label');
    const completedCountEl = document.getElementById('completed-count');

    monthLabel.textContent = `${NAMA_BULAN_MASIHI[appState.viewMonth]} ${appState.viewYear}`;
    completedCountEl.textContent = appState.completedDates.size;

    grid.innerHTML = '';

    const firstDayOfMonth = new Date(appState.viewYear, appState.viewMonth, 1).getDay();
    const daysInMonth = new Date(appState.viewYear, appState.viewMonth + 1, 0).getDate();
    const todayKey = formatDateKey(new Date());

    // Sel kosong sebelum hari pertama bulan
    for (let i = 0; i < firstDayOfMonth; i++) {
        const emptyCell = document.createElement('div');
        emptyCell.className = 'rounded-2xl bg-pink-50/30 min-h-[68px] sm:min-h-[82px]';
        grid.appendChild(emptyCell);
    }

    // Jana sel bagi setiap tarikh dalam bulan tersebut
    for (let day = 1; day <= daysInMonth; day++) {
        const dateObj = new Date(appState.viewYear, appState.viewMonth, day, 12, 0, 0);
        const dateKey = formatDateKey(dateObj);
        const status = getFastingDayStatus(dateKey);
        const isToday = dateKey === todayKey;
        const isCompleted = appState.completedDates.has(dateKey);

        const cellBtn = document.createElement('button');
        cellBtn.type = 'button';

        // Penggayaan dinamik mengikut jenis hari
        let cellClasses = 'relative flex flex-col items-center justify-between p-2 sm:p-2.5 rounded-2xl border transition-all min-h-[68px] sm:min-h-[82px] text-center focus:outline-none focus:ring-2 focus:ring-rose-400 ';
        let badgeHtml = '';

        if (status.type === 'haram') {
            cellClasses += 'bg-amber-50 border-amber-300 text-amber-900 cursor-default';
            badgeHtml = `<span class="text-[10px] sm:text-xs font-semibold px-1.5 py-0.5 rounded-lg bg-amber-200/80 text-amber-900 truncate max-w-full">Haram</span>`;
        } else if (status.type === 'puasa') {
            if (isCompleted) {
                cellClasses += 'bg-rose-500 border-rose-600 text-white shadow-md shadow-rose-300/60 hover:bg-rose-600 cursor-pointer';
                badgeHtml = `<span class="text-[10px] sm:text-xs font-bold flex items-center gap-0.5">✓ Selesai</span>`;
            } else {
                cellClasses += 'bg-pink-100/90 border-pink-300 text-rose-950 hover:bg-pink-200/80 cursor-pointer';
                badgeHtml = `<span class="text-[10px] sm:text-xs font-semibold text-rose-700">Puasa</span>`;
            }
        } else if (status.type === 'berbuka') {
            cellClasses += 'bg-white border-pink-100 text-rose-900/80 hover:border-pink-200 cursor-default';
            badgeHtml = `<span class="text-[10px] sm:text-xs font-medium text-rose-400">Berbuka</span>`;
        } else if (status.type === 'selepas') {
            cellClasses += 'bg-pink-50/35 border-pink-100/50 text-rose-300 cursor-default';
            badgeHtml = `<span class="text-[10px] text-rose-300">Tamat</span>`;
        } else {
            cellClasses += 'bg-pink-50/40 border-pink-100/60 text-rose-400 cursor-default';
            badgeHtml = `<span class="text-[10px] text-rose-300">-</span>`;
        }

        // Garisan luar tambahan jika tarikh ialah Hari Ini
        if (isToday) {
            cellClasses += ' ring-2 ring-rose-500 ring-offset-2 ring-offset-pink-50';
        }

        cellBtn.className = cellClasses;
        cellBtn.title = `${day} ${NAMA_BULAN_MASIHI[appState.viewMonth]} (${status.hijri.day} ${NAMA_BULAN_HIJRAH[status.hijri.month - 1]}) — ${status.reason}`;

        cellBtn.innerHTML = `
            <div class="w-full flex items-center justify-between">
                <span class="text-xs sm:text-sm font-bold leading-none">${day}</span>
                <span class="text-[9px] sm:text-[10px] opacity-75 leading-none">${status.hijri.day}H</span>
            </div>
            <div class="mt-1 w-full flex justify-center">
                ${badgeHtml}
            </div>
        `;

        // Interaksi klik/sentuh untuk menanda hari puasa selesai
        if (status.type === 'puasa') {
            cellBtn.addEventListener('click', () => {
                if (appState.completedDates.has(dateKey)) {
                    appState.completedDates.delete(dateKey);
                    showToast(`Tanda selesai pada ${day} ${NAMA_BULAN_MASIHI[appState.viewMonth]} dibatalkan.`);
                } else {
                    appState.completedDates.add(dateKey);
                    showToast(`Tahniah! Puasa pada ${day} ${NAMA_BULAN_MASIHI[appState.viewMonth]} ditanda selesai.`);
                }
                saveState();
                renderCalendar();
                updateHeroStatus();
                updateStreakAndGoalUI();
            });
        } else if (status.type === 'haram') {
            cellBtn.addEventListener('click', () => {
                showToast(`${status.reason}.`);
            });
        }

        grid.appendChild(cellBtn);
    }
}

/**
 * =========================================================================
 * FUNGSI SALIN TEKS & NOTIFIKASI TOAST (TANPA ALERT)
 * =========================================================================
 */
function copyText(elementId, successMessage) {
    const el = document.getElementById(elementId);
    if (!el) return;

    const textToCopy = el.innerText.trim();
    try {
        const tempTextarea = document.createElement('textarea');
        tempTextarea.value = textToCopy;
        tempTextarea.setAttribute('readonly', '');
        tempTextarea.className = 'fixed -left-full opacity-0';
        document.body.appendChild(tempTextarea);
        tempTextarea.select();
        tempTextarea.setSelectionRange(0, 99999);
        const ok = document.execCommand('copy');
        document.body.removeChild(tempTextarea);

        if (ok) {
            showToast(successMessage);
        } else {
            showToast('Gagal menyalin teks. Sila salin secara manual.');
        }
    } catch (err) {
        console.error('Ralat salinan:', err);
        showToast('Gagal menyalin teks.');
    }
}

function showToast(message) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = 'pointer-events-auto bg-rose-950/95 text-pink-50 px-4 py-3 rounded-2xl shadow-xl border border-pink-300/30 text-xs sm:text-sm font-medium flex items-center gap-2.5 transition-all duration-300 translate-y-2 opacity-0';
    toast.innerHTML = `
        <span class="w-2 h-2 rounded-full bg-pink-400 shrink-0"></span>
        <span>${message}</span>
    `;
    container.appendChild(toast);

    // Animasi masuk
    requestAnimationFrame(() => {
        toast.classList.remove('translate-y-2', 'opacity-0');
    });

    // Hilangkan selepas 3 saat
    setTimeout(() => {
        toast.classList.add('translate-y-2', 'opacity-0');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

/**
 * =========================================================================
 * PERSEDIAAN PENDENGAR ACARA (EVENT LISTENERS) & PERMULAAN
 * =========================================================================
 */
function initApp() {
    loadState();

    // Tetapkan nilai awal input tarikh mula dan butang format
    const startDateInput = document.getElementById('start-date-input');
    startDateInput.value = appState.startDateStr;

    const toggleFormatBtn = document.getElementById('toggle-format-btn');
    toggleFormatBtn.textContent = appState.use24Hour ? 'Format 24-Jam' : 'Format 12-Jam';

    // Tukar format 12/24 jam
    toggleFormatBtn.addEventListener('click', () => {
        appState.use24Hour = !appState.use24Hour;
        toggleFormatBtn.textContent = appState.use24Hour ? 'Format 24-Jam' : 'Format 12-Jam';
        saveState();
        updateLiveClock();
    });

    // Pelarasan Tarikh Hijrah (-1 / +1)
    document.getElementById('hijri-minus').addEventListener('click', () => {
        if (appState.hijriOffset > -2) {
            appState.hijriOffset -= 1;
            saveState();
            updateLiveClock();
            updateHeroStatus();
            updateStreakAndGoalUI();
            renderCalendar();
            showToast('Tarikh Hijrah dilaraskan (-1 hari).');
        }
    });

    document.getElementById('hijri-plus').addEventListener('click', () => {
        if (appState.hijriOffset < 2) {
            appState.hijriOffset += 1;
            saveState();
            updateLiveClock();
            updateHeroStatus();
            updateStreakAndGoalUI();
            renderCalendar();
            showToast('Tarikh Hijrah dilaraskan (+1 hari).');
        }
    });

    // Perubahan input tarikh mula puasa
    startDateInput.addEventListener('change', e => {
        if (e.target.value) {
            appState.startDateStr = e.target.value;
            const chosen = parseDateKey(appState.startDateStr);
            appState.viewYear = chosen.getFullYear();
            appState.viewMonth = chosen.getMonth();
            saveState();
            updateHeroStatus();
            updateStreakAndGoalUI();
            renderCalendar();
            showToast('Tarikh mula puasa telah dikemas kini!');
        }
    });

    // Butang "Mula Hari Ini"
    document.getElementById('set-today-start-btn').addEventListener('click', () => {
        const today = new Date();
        appState.startDateStr = formatDateKey(today);
        appState.viewYear = today.getFullYear();
        appState.viewMonth = today.getMonth();
        startDateInput.value = appState.startDateStr;
        saveState();
        updateHeroStatus();
        updateStreakAndGoalUI();
        renderCalendar();
        showToast('Jadual puasa ditetapkan bermula hari ini!');
    });

    // Butang Tanda Pantas Hari Ini di Hero
    document.getElementById('hero-quick-checkin-btn').addEventListener('click', () => {
        const todayKey = formatDateKey(new Date());
        const status = getFastingDayStatus(todayKey);
        if (status.type !== 'puasa') return;

        if (appState.completedDates.has(todayKey)) {
            appState.completedDates.delete(todayKey);
            showToast('Tanda puasa hari ini dibatalkan.');
        } else {
            appState.completedDates.add(todayKey);
            showToast('Alhamdulillah! Puasa hari ini ditanda selesai & streak dikemas kini!');
        }
        saveState();
        updateHeroStatus();
        updateStreakAndGoalUI();
        renderCalendar();
    });

    // Butang Salin Lafaz Niat & Doa Berbuka
    document.querySelectorAll('.copy-text-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-copy-target');
            const message = btn.getAttribute('data-copy-msg') || 'Teks berjaya disalin!';
            copyText(targetId, message);
        });
    });

    // Pendengar Acara Modal Matlamat Tempoh
    document.getElementById('open-goal-modal-btn').addEventListener('click', openGoalModal);
    document.getElementById('close-goal-modal-btn').addEventListener('click', () => {
        appState.hasChosenGoal = true;
        saveState();
        closeGoalModal();
    });

    document.getElementById('goal-modal').addEventListener('click', e => {
        if (e.target.id === 'goal-modal') {
            appState.hasChosenGoal = true;
            saveState();
            closeGoalModal();
        }
    });

    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !document.getElementById('goal-modal').classList.contains('hidden')) {
            appState.hasChosenGoal = true;
            saveState();
            closeGoalModal();
        }
    });

    document.querySelectorAll('.goal-preset-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            modalDraft.mode = 'months';
            modalDraft.months = Number(btn.getAttribute('data-preset-months'));
            syncGoalModalUI();
        });
    });

    document.getElementById('custom-months-input').addEventListener('input', e => {
        const val = parseInt(e.target.value, 10);
        if (!isNaN(val) && val >= 1) {
            modalDraft.mode = 'months';
            modalDraft.months = Math.min(60, val);
            syncGoalModalUI();
        }
    });

    document.getElementById('goal-forever-btn').addEventListener('click', () => {
        modalDraft.mode = 'forever';
        syncGoalModalUI();
    });

    document.getElementById('save-goal-btn').addEventListener('click', () => {
        appState.goalMode = modalDraft.mode;
        appState.goalMonths = Math.max(1, Math.min(60, Number(modalDraft.months) || 1));
        appState.hasChosenGoal = true;
        saveState();
        closeGoalModal();
        updateHeroStatus();
        updateStreakAndGoalUI();
        renderCalendar();

        if (appState.goalMode === 'forever') {
            showToast('Sasaran ditetapkan: Istiqamah Selamanya!');
        } else {
            showToast(`Sasaran ditetapkan: Cuba Puasa Nabi Daud selama ${appState.goalMonths} bulan!`);
        }
    });

    // Navigasi Bulan Kalendar
    document.getElementById('prev-month-btn').addEventListener('click', () => {
        appState.viewMonth -= 1;
        if (appState.viewMonth < 0) {
            appState.viewMonth = 11;
            appState.viewYear -= 1;
        }
        renderCalendar();
    });

    document.getElementById('next-month-btn').addEventListener('click', () => {
        appState.viewMonth += 1;
        if (appState.viewMonth > 11) {
            appState.viewMonth = 0;
            appState.viewYear += 1;
        }
        renderCalendar();
    });

    document.getElementById('goto-today-btn').addEventListener('click', () => {
        const today = new Date();
        appState.viewYear = today.getFullYear();
        appState.viewMonth = today.getMonth();
        renderCalendar();
    });

    // Menu Navigasi Mudah Alih
    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const mobileMenu = document.getElementById('mobile-menu');
    mobileMenuBtn.addEventListener('click', () => {
        mobileMenu.classList.toggle('hidden');
    });

    document.querySelectorAll('.mobile-nav-link').forEach(link => {
        link.addEventListener('click', () => {
            mobileMenu.classList.add('hidden');
        });
    });

    // Mulakan paparan awal & jam langsung setiap saat
    updateLiveClock();
    updateHeroStatus();
    updateStreakAndGoalUI();
    renderCalendar();
    setInterval(updateLiveClock, 1000);

    // Tanya pengguna tempoh sasaran pada lawatan pertama
    if (!appState.hasChosenGoal) {
        setTimeout(openGoalModal, 450);
    }
}

// Jalankan aplikasi sebaik halaman selesai dimuatkan
window.addEventListener('DOMContentLoaded', initApp);
