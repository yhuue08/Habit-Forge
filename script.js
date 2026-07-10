// ==============================
// HABIT FORGE - APP LOGIC
// ==============================

// ---- DATE HELPERS ----
function fmt(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}
function parseDateStr(str) {
    const [y, m, d] = str.split("-").map(Number);
    return new Date(y, m - 1, d);
}
const today = new Date();
const todayStr = fmt(today);

// ---- ACHIEVEMENT DEFINITIONS ----
// check(stats) receives a fresh snapshot every time, and thresholds use >=
// so no achievement is ever "skipped" by jumping past the exact number.
const ACHIEVEMENTS = [
    { id: "first_step", nama: "Langkah Pertama", desc: "Selesaikan 1 habit", icon: "🔥", check: s => s.totalCompletionsEver >= 1 },
    { id: "getting_started", nama: "Mulai Bergerak", desc: "Selesaikan 5 habit", icon: "⚡", check: s => s.totalCompletionsEver >= 5 },
    { id: "productive", nama: "Produktif", desc: "Selesaikan 10 habit", icon: "💪", check: s => s.totalCompletionsEver >= 10 },
    { id: "master_50", nama: "Sang Ahli", desc: "Selesaikan 50 habit", icon: "🏆", check: s => s.totalCompletionsEver >= 50 },
    { id: "century", nama: "Seratus!", desc: "Selesaikan 100 habit", icon: "👑", check: s => s.totalCompletionsEver >= 100 },
    { id: "streak_3", nama: "Momentum", desc: "Streak 3 hari beruntun", icon: "✨", check: s => s.bestStreakEver >= 3 },
    { id: "streak_7", nama: "Konsisten", desc: "Streak 7 hari beruntun", icon: "🌟", check: s => s.bestStreakEver >= 7 },
    { id: "streak_30", nama: "Legenda", desc: "Streak 30 hari beruntun", icon: "🌋", check: s => s.bestStreakEver >= 30 },
    { id: "perfect_day", nama: "Hari Sempurna", desc: "Selesaikan semua habit dalam 1 hari", icon: "🎯", check: s => s.perfectDaysCount >= 1 },
    { id: "perfect_week", nama: "Minggu Sempurna", desc: "7 hari sempurna", icon: "📅", check: s => s.perfectDaysCount >= 7 },
    { id: "rising_star", nama: "Bintang Bangkit", desc: "Capai Level 5", icon: "⭐", check: s => s.level >= 5 },
    { id: "forge_master", nama: "Master Penempa", desc: "Capai Level 10", icon: "⚒️", check: s => s.level >= 10 },
    { id: "collector", nama: "Kolektor Kebiasaan", desc: "Punya 5 habit aktif", icon: "📚", check: s => s.totalHabits >= 5 },
];

const DAY_OPTIONS = [
    { label: "Sen", value: 1 },
    { label: "Sel", value: 2 },
    { label: "Rab", value: 3 },
    { label: "Kam", value: 4 },
    { label: "Jum", value: 5 },
    { label: "Sab", value: 6 },
    { label: "Min", value: 0 },
];

const CATEGORIES = ["Semua", "Kesehatan", "Ibadah", "Olahraga", "Belajar", "Lainnya"];

// ---- STATE ----
let habits = [];
let stats = {
    xp: 0,
    level: 1,
    achievements: [],
    totalCompletionsEver: 0,
    bestStreakEver: 0,
    perfectDays: [], // array of date strings already counted as "perfect"
};
let newHabitDays = new Set([0, 1, 2, 3, 4, 5, 6]);
let activeCategoryFilter = "Semua";
let selectedDate = todayStr;
let calendarMonth = new Date(today.getFullYear(), today.getMonth(), 1);

// ---- DOM REFS ----
const input = document.getElementById("habitInput");
const button = document.getElementById("addButton");
const list = document.getElementById("habitList");
const kategori = document.getElementById("kategori");
const daysPicker = document.getElementById("daysPicker");
const emptyState = document.getElementById("emptyState");
const categoryFilterEl = document.getElementById("categoryFilter");

const ringFill = document.getElementById("ringFill");
const ringPercent = document.getElementById("ringPercent");
const progressText = document.getElementById("progressText");

const totalHabitsEl = document.getElementById("totalHabits");
const completedHabitsEl = document.getElementById("completedHabits");
const bestStreakEl = document.getElementById("bestStreak");

const levelText = document.getElementById("level");
const xpText = document.getElementById("xp");
const maxXpText = document.getElementById("maxXp");
const xpFill = document.getElementById("xpFill");

const calendarTitle = document.getElementById("calendarTitle");
const calendarGrid = document.getElementById("calendarGrid");
const selectedDateRow = document.getElementById("selectedDateRow");
const prevMonthBtn = document.getElementById("prevMonth");
const nextMonthBtn = document.getElementById("nextMonth");

const achievementsGrid = document.getElementById("achievementsGrid");
const toastContainer = document.getElementById("toastContainer");

const RING_CIRCUMFERENCE = 2 * Math.PI * 70;

// ---- STORAGE ----
function saveData() {
    localStorage.setItem("habits", JSON.stringify(habits));
    localStorage.setItem("stats", JSON.stringify(stats));
}
function loadData() {
    const habitData = localStorage.getItem("habits");
    if (habitData) {
        try { habits = JSON.parse(habitData); } catch (e) { habits = []; }
    }
    // migrate any legacy habit shape (from the old version of the app)
    habits.forEach(h => {
        if (!Array.isArray(h.dias)) h.dias = [0, 1, 2, 3, 4, 5, 6];
        if (!h.history) {
            h.history = {};
            if (h.selesai) h.history[todayStr] = true;
        }
        if (!h.id) h.id = generateId();
        if (!h.createdAt) h.createdAt = todayStr;
    });

    const statsData = localStorage.getItem("stats");
    if (statsData) {
        try { stats = Object.assign(stats, JSON.parse(statsData)); } catch (e) { /* keep defaults */ }
    } else {
        // migrate legacy separate keys if present
        const legacyXp = localStorage.getItem("xp");
        const legacyLevel = localStorage.getItem("level");
        const legacyAch = localStorage.getItem("achievements");
        if (legacyXp) stats.xp = Number(legacyXp) || 0;
        if (legacyLevel) stats.level = Number(legacyLevel) || 1;
        if (legacyAch) {
            try {
                const oldNames = JSON.parse(legacyAch);
                // old achievements were stored by name; can't map reliably, so ignore silently
            } catch (e) { /* ignore */ }
        }
    }
}

function generateId() {
    return "h_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ---- SCHEDULE / STREAK HELPERS ----
function isScheduled(habit, dateStr) {
    const day = parseDateStr(dateStr).getDay();
    return habit.dias.includes(day) && dateStr >= habit.createdAt;
}

function computeStreak(habit, uptoDateStr) {
    let streak = 0;
    let cursor = parseDateStr(uptoDateStr);
    for (let i = 0; i < 3650; i++) {
        const dStr = fmt(cursor);
        if (dStr < habit.createdAt) break;
        const day = cursor.getDay();
        if (habit.dias.includes(day)) {
            if (habit.history[dStr] === true) {
                streak++;
            } else if (dStr === uptoDateStr && habit.history[dStr] === undefined) {
                // today hasn't been decided yet - grace period, keep looking back
            } else {
                break;
            }
        }
        cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
}

function isPerfectDay(dateStr) {
    const scheduled = habits.filter(h => isScheduled(h, dateStr));
    if (scheduled.length === 0) return false;
    return scheduled.every(h => h.history[dateStr] === true);
}

function checkPerfectDay(dateStr) {
    if (isPerfectDay(dateStr) && !stats.perfectDays.includes(dateStr)) {
        stats.perfectDays.push(dateStr);
    }
}

// ---- XP & LEVEL (fixed: symmetric level up/down, no XP silently lost) ----
function xpToNext(level) {
    return level * 100;
}

function addXP(amount) {
    stats.xp += amount;
    while (stats.xp >= xpToNext(stats.level)) {
        stats.xp -= xpToNext(stats.level);
        stats.level++;
        showToast(`Naik Level! Sekarang Level ${stats.level} 🔥`, "levelup");
    }
    while (stats.xp < 0 && stats.level > 1) {
        stats.level--;
        stats.xp += xpToNext(stats.level);
    }
    if (stats.xp < 0) stats.xp = 0;
}

// ---- ACHIEVEMENTS (fixed: >= thresholds + monotonic counters, never skipped) ----
function runAchievementChecks() {
    const maxCurrentStreak = habits.reduce((max, h) => Math.max(max, computeStreak(h, todayStr)), 0);
    stats.bestStreakEver = Math.max(stats.bestStreakEver, maxCurrentStreak);

    const snapshot = {
        totalCompletionsEver: stats.totalCompletionsEver,
        bestStreakEver: stats.bestStreakEver,
        level: stats.level,
        totalHabits: habits.length,
        perfectDaysCount: stats.perfectDays.length,
    };

    ACHIEVEMENTS.forEach(def => {
        if (!stats.achievements.includes(def.id) && def.check(snapshot)) {
            stats.achievements.push(def.id);
            showToast(`Pencapaian terbuka: ${def.icon} ${def.nama}`, "achievement");
        }
    });
}

// ---- TOASTS ----
function showToast(message, type = "info") {
    const toast = document.createElement("div");
    toast.className = "toast" + (type === "danger" ? " danger" : "");
    toast.textContent = message;
    toastContainer.appendChild(toast);
    setTimeout(() => toast.remove(), 3600);
}

// ---- ACTIONS ----
function toggleHabit(id) {
    const habit = habits.find(h => h.id === id);
    if (!habit) return;
    if (selectedDate > todayStr) return; // can't complete future days
    if (!isScheduled(habit, selectedDate)) return;

    const wasDone = habit.history[selectedDate] === true;
    if (!wasDone) {
        habit.history[selectedDate] = true;
        stats.totalCompletionsEver++;
        addXP(10);
    } else {
        delete habit.history[selectedDate];
        addXP(-10);
    }

    checkPerfectDay(selectedDate);
    runAchievementChecks();
    saveData();
    render();
}

function deleteHabit(id) {
    const habit = habits.find(h => h.id === id);
    if (!habit) return;
    habits = habits.filter(h => h.id !== id);
    saveData();
    render();
    showToast(`"${habit.nama}" dihapus dari daftar.`, "danger");
}

button.addEventListener("click", () => {
    const namaHabit = input.value.trim();
    if (namaHabit === "") {
        showToast("Tolong masukkan nama habit dulu!", "danger");
        return;
    }
    if (newHabitDays.size === 0) {
        showToast("Pilih minimal satu hari untuk habit ini.", "danger");
        return;
    }
    habits.push({
        id: generateId(),
        nama: namaHabit,
        kategori: kategori.value,
        dias: Array.from(newHabitDays).sort(),
        history: {},
        createdAt: todayStr,
    });

    input.value = "";
    newHabitDays = new Set([0, 1, 2, 3, 4, 5, 6]);
    saveData();
    render();
    showToast("Habit baru ditambahkan ke tempaan! ⚒️", "info");
});

prevMonthBtn.addEventListener("click", () => {
    calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1);
    renderCalendar();
});
nextMonthBtn.addEventListener("click", () => {
    calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1);
    renderCalendar();
});

// ---- RENDER: DAYS PICKER (add-habit form) ----
function renderDaysPicker() {
    daysPicker.innerHTML = "";
    DAY_OPTIONS.forEach(opt => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "day-btn" + (newHabitDays.has(opt.value) ? " active" : "");
        btn.textContent = opt.label;
        btn.addEventListener("click", () => {
            if (newHabitDays.has(opt.value)) newHabitDays.delete(opt.value);
            else newHabitDays.add(opt.value);
            renderDaysPicker();
        });
        daysPicker.appendChild(btn);
    });
}

// ---- RENDER: CATEGORY FILTER ----
function renderCategoryFilter() {
    categoryFilterEl.innerHTML = "";
    CATEGORIES.forEach(cat => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "chip" + (activeCategoryFilter === cat ? " active" : "");
        chip.textContent = cat;
        chip.addEventListener("click", () => {
            activeCategoryFilter = cat;
            renderHabits();
            renderCategoryFilter();
        });
        categoryFilterEl.appendChild(chip);
    });
}

// ---- RENDER: HABIT LIST ----
function renderHabits() {
    list.innerHTML = "";
    let habitsToShow = habits;
    if (activeCategoryFilter !== "Semua") {
        habitsToShow = habits.filter(h => h.kategori === activeCategoryFilter);
    }

    emptyState.style.display = habitsToShow.length === 0 ? "block" : "none";

    habitsToShow.forEach(habit => {
        const scheduledToday = isScheduled(habit, selectedDate);
        const done = habit.history[selectedDate] === true;
        const streak = computeStreak(habit, todayStr);
        const isFuture = selectedDate > todayStr;

        const item = document.createElement("li");
        item.className = "habit-item" + (done ? " done" : "") + (!scheduledToday ? " not-scheduled" : "");

        const scheduleLabel = habit.dias.length === 7
            ? "Setiap hari"
            : DAY_OPTIONS.filter(o => habit.dias.includes(o.value)).map(o => o.label).join(" ");

        item.innerHTML = `
            <div class="habit-info">
                <strong>${escapeHtml(habit.nama)}</strong>
                <div class="habit-meta">
                    <span>${escapeHtml(habit.kategori)}</span>
                    <span>•</span>
                    <span>${scheduleLabel}</span>
                    ${streak > 0 ? `<span class="streak-badge">🔥 ${streak}</span>` : ""}
                    ${!scheduledToday ? "<span>(tidak dijadwalkan tanggal ini)</span>" : ""}
                </div>
            </div>
            <div class="habit-actions">
                <button class="checkBtn" ${(!scheduledToday || isFuture) ? "disabled" : ""}>${done ? "✓ Selesai" : "Checklist"}</button>
                <button class="deleteBtn">Hapus</button>
            </div>
        `;

        item.querySelector(".checkBtn").addEventListener("click", () => toggleHabit(habit.id));
        item.querySelector(".deleteBtn").addEventListener("click", () => deleteHabit(habit.id));

        list.appendChild(item);
    });
}

function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
}

// ---- RENDER: DASHBOARD (ring, stats, level) ----
function renderDashboard() {
    const scheduledToday = habits.filter(h => isScheduled(h, todayStr));
    const doneToday = scheduledToday.filter(h => h.history[todayStr] === true).length;
    const pct = scheduledToday.length === 0 ? 0 : doneToday / scheduledToday.length;

    ringFill.style.strokeDashoffset = RING_CIRCUMFERENCE * (1 - pct);
    ringPercent.textContent = Math.round(pct * 100) + "%";

    totalHabitsEl.textContent = habits.length;
    completedHabitsEl.textContent = doneToday;
    bestStreakEl.textContent = stats.bestStreakEver;

    progressText.textContent = scheduledToday.length === 0
        ? "Tidak ada habit yang dijadwalkan hari ini."
        : `${doneToday} dari ${scheduledToday.length} habit hari ini telah selesai. Semangat!`;

    levelText.textContent = stats.level;
    xpText.textContent = stats.xp;
    const needed = xpToNext(stats.level);
    maxXpText.textContent = needed;
    xpFill.style.width = Math.min(100, (stats.xp / needed) * 100) + "%";
}

// ---- RENDER: CALENDAR ----
const MONTH_NAMES = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

function renderCalendar() {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    calendarTitle.textContent = `${MONTH_NAMES[month]} ${year}`;

    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday-first index
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    calendarGrid.innerHTML = "";

    for (let i = 0; i < startOffset; i++) {
        const filler = document.createElement("div");
        filler.className = "cal-day cal-empty-cell";
        calendarGrid.appendChild(filler);
    }

    for (let d = 1; d <= daysInMonth; d++) {
        const dateObj = new Date(year, month, d);
        const dStr = fmt(dateObj);
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "cal-day";
        cell.textContent = d;

        const scheduled = habits.filter(h => isScheduled(h, dStr));
        if (scheduled.length > 0) {
            const done = scheduled.filter(h => h.history[dStr] === true).length;
            if (done === scheduled.length) cell.classList.add("cal-full");
            else if (done > 0) cell.classList.add("cal-partial");
        }
        if (dStr === todayStr) cell.classList.add("cal-today");
        if (dStr === selectedDate) cell.classList.add("cal-selected");
        if (dStr > todayStr) {
            cell.classList.add("cal-future");
            cell.disabled = true;
        }

        cell.addEventListener("click", () => {
            selectedDate = dStr;
            render();
        });

        calendarGrid.appendChild(cell);
    }

    renderSelectedDateRow();
}

function renderSelectedDateRow() {
    const dateObj = parseDateStr(selectedDate);
    const label = dateObj.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    selectedDateRow.innerHTML = `<span>Menandai untuk: <strong>${label}</strong></span>`;
    if (selectedDate !== todayStr) {
        const backBtn = document.createElement("button");
        backBtn.textContent = "Kembali ke hari ini";
        backBtn.addEventListener("click", () => {
            selectedDate = todayStr;
            render();
        });
        selectedDateRow.appendChild(backBtn);
    }
}

// ---- RENDER: ACHIEVEMENTS ----
function renderAchievements() {
    achievementsGrid.innerHTML = "";
    ACHIEVEMENTS.forEach(def => {
        const unlocked = stats.achievements.includes(def.id);
        const badge = document.createElement("div");
        badge.className = "achievement-badge " + (unlocked ? "unlocked" : "locked");
        badge.innerHTML = `
            <span class="a-icon">${unlocked ? def.icon : "🔒"}</span>
            <span class="a-name">${def.nama}</span>
            <span class="a-desc">${def.desc}</span>
        `;
        achievementsGrid.appendChild(badge);
    });
}

// ---- MASTER RENDER ----
function render() {
    renderDaysPicker();
    renderCategoryFilter();
    renderHabits();
    renderDashboard();
    renderCalendar();
    renderAchievements();
}

// ---- START APP ----
loadData();
render();
