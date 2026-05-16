// ==================== CONFIGURATION ====================
const GOOGLE_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxPOIC9fLJjiTmaex3P-qYhfYLvsi11DNmtoW5wOdFn1GKvwB38JyYptRFf_u_n36kbfw/exec';
const TOURNAMENT_DATE = new Date('2026-05-20T00:00:00+03:00').getTime();
const ADMIN_AUTH_KEY = 'virusAdminAuth';
const TEAM_SESSION_KEY = 'virusTeamSession';

// ==================== STATE ====================
let latestTeams = [];
let latestPlayers = [];
let latestBracket = [];
let adminAuth = null;
let countdownTimer = null;

// ==================== INIT ====================
document.addEventListener('DOMContentLoaded', () => {
    bindUiEvents();
    startCountdown();
    loadPublicData();
    restoreStoredSession();
});

function bindUiEvents() {
    on('registerBtn', 'click', () => openModal('registrationModal'));
    on('headerLoginBtn', 'click', () => openModal('loginModal'));
    on('closeModal', 'click', () => closeModalById('registrationModal'));
    on('closeLogin', 'click', () => closeModalById('loginModal'));
    on('cancelRegistrationBtn', 'click', () => closeModalById('registrationModal'));
    on('registrationForm', 'submit', handleRegistration);
    on('loginForm', 'submit', handleLogin);
    on('refreshPublicBtn', 'click', loadPublicData);
    on('adminRefreshBtn', 'click', loadAdminData);
    on('adminLogoutBtn', 'click', logoutAdmin);
    on('updateVideoBtn', 'click', handleVideoUpdate);
    on('generateRound1Btn', 'click', () => handleGenerateRound('generateRound1'));
    on('generateNextRoundBtn', 'click', () => handleGenerateRound('generateNextRound'));
    on('updatePlayerStatsBtn', 'click', handlePlayerStatsUpdate);
    on('bracketTabBtn', 'click', () => switchPublicTab('bracket'));
    on('playersTabBtn', 'click', () => switchPublicTab('players'));
    on('playerStatsTeam', 'change', populatePlayerSelect);
    on('playerStatsName', 'change', syncSelectedPlayerInputs);

    const registrationModal = $('registrationModal');
    if (registrationModal) {
        registrationModal.addEventListener('click', (event) => {
            if (event.target === registrationModal) closeModalById('registrationModal');
        });
    }

    const loginModal = $('loginModal');
    if (loginModal) {
        loginModal.addEventListener('click', (event) => {
            if (event.target === loginModal) closeModalById('loginModal');
        });
    }

    const adminTeamsBody = $('adminTeamsBody');
    if (adminTeamsBody) {
        adminTeamsBody.addEventListener('click', handleAdminTableClick);
    }

    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        closeModalById('registrationModal');
        closeModalById('loginModal');
    });
}

function on(id, eventName, handler) {
    const element = $(id);
    if (element) element.addEventListener(eventName, handler);
}

function $(id) {
    return document.getElementById(id);
}

// ==================== API ====================
async function apiCall(payload) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20000);

    try {
        const response = await fetch(GOOGLE_APPS_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify(payload),
            signal: controller.signal
        });

        const text = await response.text();
        let data;

        try {
            data = JSON.parse(text);
        } catch (error) {
            throw new Error('Invalid server response. Redeploy the Apps Script Web App and update the /exec URL.');
        }

        if (!response.ok) {
            throw new Error(data.message || `HTTP error ${response.status}`);
        }

        return data;
    } finally {
        window.clearTimeout(timeout);
    }
}

function adminPayload(payload) {
    if (!adminAuth) {
        throw new Error('Admin session expired. Please login again.');
    }

    return {
        ...payload,
        adminUsername: adminAuth.username,
        adminPassword: adminAuth.password
    };
}

// ==================== PUBLIC DATA ====================
async function loadPublicData() {
    setVisibility('publicLoading', true);

    try {
        const data = await apiCall({ action: 'getLeaderboard' });

        if (!data.success) {
            throw new Error(data.message || 'Unable to load tournament data.');
        }

        applyTournamentData(data, false);
    } catch (error) {
        renderBracketError(error.message);
        renderPlayersError(error.message);
    } finally {
        setVisibility('publicLoading', false);
    }
}

function applyTournamentData(data, includeAdmin) {
    latestTeams = Array.isArray(data.teams) ? data.teams : [];
    latestPlayers = Array.isArray(data.players) ? data.players : [];
    latestBracket = Array.isArray(data.bracket) ? data.bracket : [];

    renderLiveStream(data.videoId, data.embedUrl);
    renderBracket(latestBracket);
    renderPlayerStats(latestPlayers);
    updatePublicStats(latestTeams, latestPlayers);

    if (includeAdmin) {
        renderAdminTeams(latestTeams);
        populateTeamSelect();
    }
}

function switchPublicTab(tab) {
    const isBracket = tab === 'bracket';

    toggleHidden('bracketTab', !isBracket);
    toggleHidden('playersTab', isBracket);

    const bracketBtn = $('bracketTabBtn');
    const playersBtn = $('playersTabBtn');

    if (bracketBtn) {
        bracketBtn.classList.toggle('tab-active', isBracket);
        bracketBtn.classList.toggle('btn-primary', isBracket);
        bracketBtn.classList.toggle('btn-secondary', !isBracket);
    }

    if (playersBtn) {
        playersBtn.classList.toggle('tab-active', !isBracket);
        playersBtn.classList.toggle('btn-primary', !isBracket);
        playersBtn.classList.toggle('btn-secondary', isBracket);
    }
}

function renderBracket(matches) {
    const container = $('bracketRounds');
    if (!container) return;

    if (!matches.length) {
        container.innerHTML = `
            <div class="rounded-xl border border-neon/20 bg-white/5 p-6 text-center text-slate-300">
                لم يتم توليد مواجهات البطولة بعد. ستظهر الشجرة هنا فور توليد Round 1 من لوحة المدير.
            </div>
        `;
        return;
    }

    const grouped = groupByRound(matches);
    container.innerHTML = Object.keys(grouped)
        .sort((a, b) => Number(a) - Number(b))
        .map((roundNumber) => {
            const roundMatches = grouped[roundNumber];
            const label = roundMatches[0].roundLabel || `Round ${roundNumber}`;

            return `
                <section class="rounded-xl border border-neon/20 bg-black/30 p-4">
                    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
                        <h3 class="text-xl font-black text-gold">${escapeHtml(label)}</h3>
                        <span class="rounded-full border border-neon/30 bg-neon/10 px-3 py-1 text-xs font-black text-gold">Round ${roundNumber}</span>
                    </div>
                    <div class="grid gap-3 lg:grid-cols-2">
                        ${roundMatches.map(renderMatchCard).join('')}
                    </div>
                </section>
            `;
        })
        .join('');
}

function renderMatchCard(match) {
    return `
        <article class="rounded-lg border border-neon/20 bg-white/5 p-4">
            <div class="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span>${escapeHtml(match.matchTime || 'لم يتم تحديد الوقت')}</span>
                <span>${escapeHtml(translateMatchStatus(match.status))}</span>
            </div>
            <div class="grid gap-3 md:grid-cols-[1fr_auto_1fr] md:items-center">
                ${renderMatchTeam(match.teamA, match.winnerTeam, match.teamAEliminated)}
                <div class="text-center text-lg font-black text-gold">VS</div>
                ${renderMatchTeam(match.teamB, match.winnerTeam, match.teamBEliminated)}
            </div>
        </article>
    `;
}

function renderMatchTeam(teamName, winnerTeam, isEliminated) {
    const isBye = teamName === 'BYE';
    const isWinner = winnerTeam && winnerTeam === teamName;

    return `
        <div class="rounded-lg border ${isWinner ? 'border-emerald-400/40 bg-emerald-500/10' : 'border-white/10 bg-black/20'} p-3 text-center">
            <div class="font-black ${isBye ? 'text-slate-500' : 'text-white'}">${escapeHtml(teamName || '-')}</div>
            <div class="mt-2 flex justify-center gap-2">
                ${isWinner ? '<span class="rounded-full border border-emerald-400/40 bg-emerald-500/10 px-2 py-1 text-xs font-black text-emerald-200">تأهل</span>' : ''}
                ${isEliminated ? '<span class="rounded-full border border-red-400/40 bg-red-500/10 px-2 py-1 text-xs font-black text-red-200">مُقصى</span>' : ''}
            </div>
        </div>
    `;
}

function renderPlayerStats(players) {
    const tbody = $('playersStatsBody');
    if (!tbody) return;

    if (!players.length) {
        tbody.innerHTML = `
            <tr>
                <td class="table-cell text-center text-slate-400" colspan="6">لا توجد إحصائيات لاعبين حتى الآن.</td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = players.map((player, index) => {
        const eliminated = isPlayerEliminated(player);

        return `
            <tr class="transition hover:bg-neon/5">
                <td class="table-cell font-black text-gold">#${index + 1}</td>
                <td class="table-cell font-black">
                    ${escapeHtml(player.playerName)}
                    ${eliminated ? '<span class="mr-2 rounded-full border border-red-400/40 bg-red-500/10 px-2 py-1 text-xs font-black text-red-200">مُقصى</span>' : ''}
                </td>
                <td class="table-cell">${escapeHtml(player.teamName)}</td>
                <td class="table-cell">${formatNumber(player.matchesPlayed)}</td>
                <td class="table-cell font-black text-gold">${formatNumber(player.kills)}</td>
                <td class="table-cell">${eliminated ? 'Eliminated' : 'Active'}</td>
            </tr>
        `;
    }).join('');
}

function updatePublicStats(teams, players) {
    const totalKills = players.reduce((sum, player) => sum + toNumber(player.kills), 0);
    setText('statTeams', teams.length);
    setText('statPlayers', players.length);
    setText('statKills', formatNumber(totalKills));
}

function renderBracketError(message) {
    const container = $('bracketRounds');
    if (container) {
        container.innerHTML = `<div class="rounded-xl border border-red-400/40 bg-red-500/10 p-5 text-center text-red-200">${escapeHtml(message)}</div>`;
    }
}

function renderPlayersError(message) {
    const tbody = $('playersStatsBody');
    if (tbody) {
        tbody.innerHTML = `<tr><td class="table-cell text-center text-red-300" colspan="6">${escapeHtml(message)}</td></tr>`;
    }
}

function renderLiveStream(videoId, embedUrl) {
    const frame = $('liveStreamFrame');
    const placeholder = $('livePlaceholder');
    const videoInput = $('videoInput');

    if (!frame || !placeholder) return;

    if (videoId && embedUrl) {
        frame.src = embedUrl;
        frame.classList.remove('hidden');
        placeholder.classList.add('hidden');

        if (videoInput && adminAuth) {
            videoInput.value = `https://www.youtube.com/watch?v=${videoId}`;
        }
    } else {
        frame.removeAttribute('src');
        frame.classList.add('hidden');
        placeholder.classList.remove('hidden');

        if (videoInput && adminAuth) {
            videoInput.value = '';
        }
    }
}

// ==================== REGISTRATION ====================
async function handleRegistration(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const payload = {
        action: 'registerTeam',
        teamName: valueOf('teamName'),
        captainPhone: valueOf('captainPhone'),
        password: valueOf('password'),
        player1: valueOf('player1'),
        player2: valueOf('player2'),
        player3: valueOf('player3'),
        player4: valueOf('player4')
    };

    if (!payload.teamName || !payload.captainPhone || !payload.password || !payload.player1 || !payload.player2 || !payload.player3 || !payload.player4) {
        showAlert('registrationAlert', 'أكمل كل بيانات التسجيل أولاً.', 'error');
        return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    setButtonLoading(submitButton, true, 'جاري الإرسال...');
    hideAlert('registrationSuccess');
    showAlert('registrationAlert', 'جاري تسجيل الفريق...', 'info');

    try {
        const result = await apiCall(payload);
        if (!result.success) throw new Error(result.message || 'Registration failed.');

        hideAlert('registrationAlert');
        showAlert('registrationSuccess', result.message, 'success');
        form.reset();
        await loadPublicData();
        window.setTimeout(() => closeModalById('registrationModal'), 1000);
    } catch (error) {
        showAlert('registrationAlert', error.message, 'error');
    } finally {
        setButtonLoading(submitButton, false);
    }
}

// ==================== LOGIN / SESSION ISOLATION ====================
async function handleLogin(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const username = valueOf('loginUsername');
    const password = valueOf('loginPassword');

    if (!username || !password) {
        showAlert('loginAlert', 'أدخل اسم المستخدم وكلمة المرور.', 'error');
        return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    setButtonLoading(submitButton, true, 'جاري التحقق...');
    showAlert('loginAlert', 'جاري التحقق من البيانات...', 'info');

    try {
        const result = await apiCall({ action: 'login', username, password });
        if (!result.success) throw new Error(result.message || 'Login failed.');

        if (result.isAdmin === true || result.role === 'admin') {
            destroyTeamSession();
            adminAuth = { username, password };
            localStorage.setItem(ADMIN_AUTH_KEY, JSON.stringify(adminAuth));
            closeModalById('loginModal');
            form.reset();
            showAdminDashboard();
            applyTournamentData(result, true);
            return;
        }

        destroyAdminSession();
        localStorage.setItem(TEAM_SESSION_KEY, JSON.stringify(result.team));
        closeModalById('loginModal');
        form.reset();
        renderTeamDashboard(result.team);
    } catch (error) {
        showAlert('loginAlert', error.message, 'error');
    } finally {
        setButtonLoading(submitButton, false);
    }
}

function restoreStoredSession() {
    const savedAdmin = localStorage.getItem(ADMIN_AUTH_KEY);
    if (savedAdmin) {
        try {
            adminAuth = JSON.parse(savedAdmin);
            localStorage.removeItem(TEAM_SESSION_KEY);
            showAdminDashboard();
            loadAdminData();
            return;
        } catch (error) {
            destroyAdminSession();
        }
    }

    const savedTeam = localStorage.getItem(TEAM_SESSION_KEY);
    if (savedTeam) {
        try {
            renderTeamDashboard(JSON.parse(savedTeam));
        } catch (error) {
            localStorage.removeItem(TEAM_SESSION_KEY);
        }
    }
}

function destroyAdminSession() {
    adminAuth = null;
    localStorage.removeItem(ADMIN_AUTH_KEY);
    const dashboard = $('adminDashboard');
    if (dashboard) dashboard.classList.add('hidden');
}

function destroyTeamSession() {
    localStorage.removeItem(TEAM_SESSION_KEY);
    const card = $('teamDashboardCard');
    if (card) card.classList.add('hidden');
}

// ==================== TEAM DASHBOARD ====================
function renderTeamDashboard(team) {
    const card = $('teamDashboardCard');
    if (!card || !team) return;

    card.classList.remove('hidden');
    setText('teamDashboardName', `فريق ${team.teamName || '-'}`);
    setText('teamOpponent', team.opponentTeam || 'لم يتم تحديد خصم');
    setText('teamMatchTime', team.matchTime || 'لم يتم تحديد توقيت');
    setText('teamRoundNumber', team.roundNumber ? `Round ${team.roundNumber}` : '-');

    const status = $('teamEliminationStatus');
    if (status) {
        const eliminated = team.isEliminated === true || String(team.isEliminated).toLowerCase() === 'true';
        status.textContent = eliminated ? 'مُقصى' : 'نشط';
        status.className = eliminated
            ? 'rounded-full border border-red-400/40 bg-red-500/10 px-3 py-1 text-xs font-black text-red-200'
            : 'rounded-full border border-neon/40 bg-neon/10 px-3 py-1 text-xs font-black text-gold';
    }

    const list = $('opponentPlayersList');
    if (!list) return;

    const players = Array.isArray(team.opponentPlayers) ? team.opponentPlayers : [];
    if (!players.length) {
        list.innerHTML = '<div class="rounded-lg border border-white/10 bg-black/20 p-3 text-slate-400 md:col-span-4">لا توجد IDs متاحة للخصم حالياً.</div>';
        return;
    }

    list.innerHTML = players.map((player, index) => `
        <div class="rounded-lg border border-neon/20 bg-black/30 p-3">
            <div class="text-xs text-slate-500">Player ${index + 1}</div>
            <div class="mt-1 font-black text-gold">${escapeHtml(player)}</div>
        </div>
    `).join('');

    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ==================== ADMIN DASHBOARD ====================
function showAdminDashboard() {
    const dashboard = $('adminDashboard');
    if (!dashboard) return;
    dashboard.classList.remove('hidden');
    hideAlert('adminAlert');
    dashboard.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function logoutAdmin() {
    destroyAdminSession();
    renderAdminTeams([]);
    hideAlert('adminAlert');
}

async function loadAdminData() {
    if (!adminAuth) return;
    const button = $('adminRefreshBtn');
    setButtonLoading(button, true, 'جاري التحديث...');

    try {
        const result = await apiCall(adminPayload({ action: 'getLeaderboard' }));
        if (!result.success) throw new Error(result.message || 'Unable to load admin data.');
        applyTournamentData(result, true);
        showAlert('adminAlert', 'تم تحديث بيانات لوحة المدير.', 'success');
    } catch (error) {
        showAlert('adminAlert', error.message, 'error');
        if (/credentials|required|expired/i.test(error.message)) destroyAdminSession();
    } finally {
        setButtonLoading(button, false);
    }
}

function renderAdminTeams(teams) {
    const tbody = $('adminTeamsBody');
    if (!tbody) return;

    if (!teams.length) {
        tbody.innerHTML = '<tr><td class="table-cell text-center text-slate-400" colspan="8">لا توجد فرق محملة.</td></tr>';
        return;
    }

    tbody.innerHTML = teams.map((team) => {
        const active = String(team.status || '').toLowerCase() === 'active';
        const eliminated = team.isEliminated === true || String(team.isEliminated).toLowerCase() === 'true';

        return `
            <tr class="transition hover:bg-neon/5" data-team="${escapeAttr(team.teamName)}">
                <td class="table-cell font-black">${escapeHtml(team.teamName)}</td>
                <td class="table-cell">${statusBadge(team.status)}</td>
                <td class="table-cell">${eliminated ? eliminatedBadge() : '<span class="text-emerald-300">لا</span>'}</td>
                <td class="table-cell">${escapeHtml(team.opponentTeam || '-')}</td>
                <td class="table-cell"><input class="field w-24" data-field="points" type="number" min="0" value="${toNumber(team.points)}"></td>
                <td class="table-cell"><input class="field w-24" data-field="kills" type="number" min="0" value="${toNumber(team.kills)}"></td>
                <td class="table-cell"><input class="field w-24" data-field="deaths" type="number" min="0" value="${toNumber(team.deaths)}"></td>
                <td class="table-cell">
                    <div class="flex flex-wrap gap-2">
                        <button class="btn-primary px-3 py-2 text-xs" data-action="save-team" type="button">Save</button>
                        <button class="btn-secondary px-3 py-2 text-xs" data-action="toggle-status" type="button">${active ? 'Deactivate' : 'Activate'}</button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

async function handleAdminTableClick(event) {
    const button = event.target.closest('button[data-action]');
    if (!button || !adminAuth) return;

    const row = button.closest('tr[data-team]');
    if (!row) return;

    const teamName = row.dataset.team;
    const action = button.dataset.action;

    if (action === 'save-team') {
        await saveTeamTotals(row, teamName, button);
    }

    if (action === 'toggle-status') {
        await toggleTeamStatus(teamName, button);
    }
}

async function saveTeamTotals(row, teamName, button) {
    setButtonLoading(button, true, 'Saving...');

    try {
        const result = await apiCall(adminPayload({
            action: 'updatePoints',
            teamName,
            points: numberField(row, 'points'),
            kills: numberField(row, 'kills'),
            deaths: numberField(row, 'deaths')
        }));

        if (!result.success) throw new Error(result.message || 'Unable to update team.');
        applyTournamentData(result, true);
        showAlert('adminAlert', result.message || 'تم تحديث بيانات الفريق.', 'success');
    } catch (error) {
        showAlert('adminAlert', error.message, 'error');
    } finally {
        setButtonLoading(button, false);
    }
}

async function toggleTeamStatus(teamName, button) {
    setButtonLoading(button, true, 'Updating...');

    try {
        const result = await apiCall(adminPayload({ action: 'toggleStatus', teamName }));
        if (!result.success) throw new Error(result.message || 'Unable to update team status.');
        applyTournamentData(result, true);
        showAlert('adminAlert', result.message || 'تم تحديث حالة الفريق.', 'success');
    } catch (error) {
        showAlert('adminAlert', error.message, 'error');
    } finally {
        setButtonLoading(button, false);
    }
}

async function handleGenerateRound(action) {
    if (!adminAuth) return;

    const button = $(action === 'generateRound1' ? 'generateRound1Btn' : 'generateNextRoundBtn');
    setButtonLoading(button, true, 'Generating...');

    try {
        const result = await apiCall(adminPayload({
            action,
            matchTime: valueOf('roundMatchTime')
        }));

        if (!result.success) throw new Error(result.message || 'Unable to generate round.');
        applyTournamentData(result, true);
        showAlert('adminAlert', result.message || 'تم توليد المواجهات.', 'success');
    } catch (error) {
        showAlert('adminAlert', error.message, 'error');
    } finally {
        setButtonLoading(button, false);
    }
}

async function handlePlayerStatsUpdate() {
    if (!adminAuth) return;

    const button = $('updatePlayerStatsBtn');
    setButtonLoading(button, true, 'Saving...');

    try {
        const result = await apiCall(adminPayload({
            action: 'updatePlayerStats',
            teamName: valueOf('playerStatsTeam'),
            playerName: valueOf('playerStatsName'),
            kills: valueOf('playerStatsKills'),
            matchesPlayed: valueOf('playerStatsMatches'),
            result: valueOf('teamRoundResult')
        }));

        if (!result.success) throw new Error(result.message || 'Unable to update player stats.');
        applyTournamentData(result, true);
        showAlert('adminAlert', result.message || 'تم تحديث إحصائيات اللاعب.', 'success');
    } catch (error) {
        showAlert('adminAlert', error.message, 'error');
    } finally {
        setButtonLoading(button, false);
    }
}

async function handleVideoUpdate() {
    if (!adminAuth) {
        showAlert('adminAlert', 'سجّل دخولك كمدير أولاً.', 'error');
        return;
    }

    const button = $('updateVideoBtn');
    setButtonLoading(button, true, 'Updating...');

    try {
        const result = await apiCall(adminPayload({
            action: 'updateVideo',
            videoUrl: valueOf('videoInput')
        }));

        if (!result.success) throw new Error(result.message || 'Video update failed.');
        renderLiveStream(result.videoId, result.embedUrl);
        showAlert('adminAlert', result.message || 'تم تحديث البث.', 'success');
    } catch (error) {
        showAlert('adminAlert', error.message, 'error');
    } finally {
        setButtonLoading(button, false);
    }
}

function populateTeamSelect() {
    const select = $('playerStatsTeam');
    if (!select) return;

    const previousValue = select.value;
    select.innerHTML = latestTeams.map((team) => (
        `<option value="${escapeAttr(team.teamName)}">${escapeHtml(team.teamName)}</option>`
    )).join('');

    if (previousValue) select.value = previousValue;
    populatePlayerSelect();
}

function populatePlayerSelect() {
    const teamSelect = $('playerStatsTeam');
    const playerSelect = $('playerStatsName');
    if (!teamSelect || !playerSelect) return;

    const teamName = teamSelect.value;
    const players = latestPlayers.filter((player) => player.teamName === teamName);

    playerSelect.innerHTML = players.map((player) => (
        `<option value="${escapeAttr(player.playerName)}">${escapeHtml(player.playerName)}</option>`
    )).join('');

    syncSelectedPlayerInputs();
}

function syncSelectedPlayerInputs() {
    const teamName = valueOf('playerStatsTeam');
    const playerName = valueOf('playerStatsName');
    const player = latestPlayers.find((item) => item.teamName === teamName && item.playerName === playerName);

    const kills = $('playerStatsKills');
    const matches = $('playerStatsMatches');

    if (kills) kills.value = player ? toNumber(player.kills) : 0;
    if (matches) matches.value = player ? toNumber(player.matchesPlayed) : 0;
}

// ==================== MODALS ====================
function openModal(id) {
    const modal = $(id);
    if (!modal) return;
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    document.body.classList.add('overflow-hidden');
}

function closeModalById(id) {
    const modal = $(id);
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');

    const anyOpen = document.querySelector('.modal-backdrop.flex');
    if (!anyOpen) document.body.classList.remove('overflow-hidden');

    if (id === 'registrationModal') {
        hideAlert('registrationAlert');
        hideAlert('registrationSuccess');
    }

    if (id === 'loginModal') {
        hideAlert('loginAlert');
    }
}

// ==================== COUNTDOWN ====================
function startCountdown() {
    if (countdownTimer) window.clearInterval(countdownTimer);

    const tick = () => {
        const countdown = $('countdown');
        if (!countdown) return;

        const distance = TOURNAMENT_DATE - Date.now();
        if (distance <= 0) {
            countdown.textContent = 'البطولة بدأت';
            return;
        }

        const days = Math.floor(distance / 86400000);
        const hours = Math.floor((distance % 86400000) / 3600000);
        const minutes = Math.floor((distance % 3600000) / 60000);
        const seconds = Math.floor((distance % 60000) / 1000);

        countdown.textContent = `${pad(days)}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
    };

    tick();
    countdownTimer = window.setInterval(tick, 1000);
}

// ==================== HELPERS ====================
function valueOf(id) {
    const element = $(id);
    return element ? element.value.trim() : '';
}

function numberField(row, field) {
    const input = row.querySelector(`[data-field="${field}"]`);
    return Math.max(parseInt(input ? input.value : '0', 10) || 0, 0);
}

function groupByRound(matches) {
    return matches.reduce((groups, match) => {
        const roundNumber = String(match.roundNumber || 1);
        if (!groups[roundNumber]) groups[roundNumber] = [];
        groups[roundNumber].push(match);
        return groups;
    }, {});
}

function translateMatchStatus(status) {
    const value = String(status || '').toLowerCase();
    if (value === 'completed') return 'انتهت';
    if (value === 'bye') return 'تأهل تلقائي';
    return 'مجدولة';
}

function isPlayerEliminated(player) {
    return String(player.eliminationStatus || '').toLowerCase() === 'eliminated';
}

function statusBadge(status) {
    const value = String(status || 'Pending');
    const active = value.toLowerCase() === 'active';
    const pending = value.toLowerCase() === 'pending';
    const className = active
        ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
        : pending
            ? 'border-yellow-400/40 bg-yellow-500/10 text-yellow-200'
            : 'border-red-400/40 bg-red-500/10 text-red-200';

    return `<span class="rounded-full border px-3 py-1 text-xs font-black ${className}">${escapeHtml(value)}</span>`;
}

function eliminatedBadge() {
    return '<span class="rounded-full border border-red-400/40 bg-red-500/10 px-3 py-1 text-xs font-black text-red-200">مُقصى</span>';
}

function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value;
}

function setVisibility(id, visible) {
    const element = $(id);
    if (!element) return;
    element.classList.toggle('hidden', !visible);
}

function toggleHidden(id, hidden) {
    const element = $(id);
    if (element) element.classList.toggle('hidden', hidden);
}

function showAlert(id, message, type) {
    const element = $(id);
    if (!element) return;

    const variants = {
        success: 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200',
        error: 'border-red-400/40 bg-red-500/10 text-red-200',
        info: 'border-yellow-400/40 bg-yellow-500/10 text-yellow-200'
    };

    element.className = `rounded-lg border px-4 py-3 text-sm font-bold ${variants[type] || variants.info}`;
    element.textContent = message;
    element.classList.remove('hidden');
}

function hideAlert(id) {
    const element = $(id);
    if (element) element.classList.add('hidden');
}

function setButtonLoading(button, loading, loadingText) {
    if (!button) return;

    if (loading) {
        button.dataset.originalText = button.textContent;
        button.textContent = loadingText || 'Loading...';
        button.disabled = true;
        button.classList.add('opacity-70', 'cursor-wait');
        return;
    }

    button.textContent = button.dataset.originalText || button.textContent;
    button.disabled = false;
    button.classList.remove('opacity-70', 'cursor-wait');
}

function toNumber(value) {
    const number = parseInt(value, 10);
    return Number.isFinite(number) && number > 0 ? number : 0;
}

function formatNumber(value) {
    return toNumber(value).toLocaleString('en-US');
}

function pad(value) {
    return String(value).padStart(2, '0');
}

function escapeHtml(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function escapeAttr(value) {
    return escapeHtml(value).replace(/`/g, '&#096;');
}
