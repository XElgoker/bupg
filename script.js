// ==================== CONFIGURATION ====================
const GOOGLE_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyoz3GSjLGg9Qfbv7tBdlJKLbQ7xT5TCXV6OpLbNjZ0MZVMj0S5xr6_Sk6BNtyhjwGoaA/exec';
const TOURNAMENT_DATE = new Date('2026-05-20T00:00:00+03:00').getTime();

// ==================== STATE ====================
let latestTeams = [];
let adminAuth = null;
let countdownTimer = null;

// ==================== INIT ====================
document.addEventListener('DOMContentLoaded', () => {
    bindUiEvents();
    startCountdown();
    loadPublicData();
    restoreAdminSession();
});

function bindUiEvents() {
    on('registerBtn', 'click', () => openModal('registrationModal'));
    on('headerLoginBtn', 'click', () => openModal('loginModal'));
    on('closeModal', 'click', () => closeModalById('registrationModal'));
    on('closeLogin', 'click', () => closeModalById('loginModal'));
    on('cancelRegistrationBtn', 'click', () => closeModalById('registrationModal'));
    on('registrationForm', 'submit', handleRegistration);
    on('loginForm', 'submit', handleLogin);
    on('refreshLeaderboardBtn', 'click', loadPublicData);
    on('adminRefreshBtn', 'click', loadAdminData);
    on('adminLogoutBtn', 'click', logoutAdmin);
    on('updateVideoBtn', 'click', handleVideoUpdate);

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
            throw new Error('Invalid server response. Redeploy the Apps Script web app and try again.');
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
    setVisibility('leaderboardLoading', true);

    try {
        const data = await apiCall({ action: 'getLeaderboard' });

        if (!data.success) {
            throw new Error(data.message || 'Unable to load leaderboard.');
        }

        latestTeams = Array.isArray(data.teams) ? data.teams : [];
        renderLeaderboard(latestTeams);
        renderLiveStream(data.videoId, data.embedUrl);
        updatePublicStats(latestTeams);
    } catch (error) {
        renderLeaderboardError(error.message);
    } finally {
        setVisibility('leaderboardLoading', false);
    }
}

function renderLeaderboard(teams) {
    const tbody = $('leaderboardBody');
    if (!tbody) return;

    if (!teams.length) {
        tbody.innerHTML = `
            <tr>
                <td class="table-cell text-center text-slate-400" colspan="6">No active teams yet.</td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = teams.map((team, index) => {
        const kills = toNumber(team.kills);
        const deaths = toNumber(team.deaths);
        const kd = kills / Math.max(deaths, 1);

        return `
            <tr class="transition hover:bg-neon/5">
                <td class="table-cell font-black text-gold">#${index + 1}</td>
                <td class="table-cell font-black">${escapeHtml(team.teamName)}</td>
                <td class="table-cell font-black text-gold">${formatNumber(team.points)}</td>
                <td class="table-cell text-emerald-300">${formatNumber(kills)}</td>
                <td class="table-cell text-red-300">${formatNumber(deaths)}</td>
                <td class="table-cell font-bold">${kd.toFixed(2)}</td>
            </tr>
        `;
    }).join('');
}

function renderLeaderboardError(message) {
    const tbody = $('leaderboardBody');
    if (!tbody) return;

    tbody.innerHTML = `
        <tr>
            <td class="table-cell text-center text-red-300" colspan="6">${escapeHtml(message || 'Leaderboard unavailable.')}</td>
        </tr>
    `;
}

function updatePublicStats(teams) {
    const totalPoints = teams.reduce((sum, team) => sum + toNumber(team.points), 0);
    const totalKills = teams.reduce((sum, team) => sum + toNumber(team.kills), 0);

    setText('statTeams', teams.length);
    setText('statKills', formatNumber(totalKills));
    setText('statPoints', formatNumber(totalPoints));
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
        showAlert('registrationAlert', 'Please complete all registration fields.', 'error');
        return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    setButtonLoading(submitButton, true, 'Submitting...');
    hideAlert('registrationSuccess');
    showAlert('registrationAlert', 'Submitting registration...', 'info');

    try {
        const result = await apiCall(payload);

        if (!result.success) {
            throw new Error(result.message || 'Registration failed.');
        }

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

// ==================== LOGIN / ADMIN ====================
async function handleLogin(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const username = valueOf('loginUsername');
    const password = valueOf('loginPassword');

    if (!username || !password) {
        showAlert('loginAlert', 'Enter username and password.', 'error');
        return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    setButtonLoading(submitButton, true, 'Checking...');
    showAlert('loginAlert', 'Checking credentials...', 'info');

    try {
        const result = await apiCall({
            action: 'login',
            username,
            password
        });

        if (!result.success) {
            throw new Error(result.message || 'Login failed.');
        }

        if (result.role === 'admin') {
            adminAuth = { username, password };
            sessionStorage.setItem('pubgAdminAuth', JSON.stringify(adminAuth));
            closeModalById('loginModal');
            form.reset();
            showAdminDashboard(result.teams || []);
            renderLiveStream(result.videoId, result.embedUrl);
            return;
        }

        showAlert('loginAlert', result.message || 'Team login successful. Admin tools require admin credentials.', 'success');
    } catch (error) {
        showAlert('loginAlert', error.message, 'error');
    } finally {
        setButtonLoading(submitButton, false);
    }
}

function restoreAdminSession() {
    try {
        const saved = sessionStorage.getItem('pubgAdminAuth');
        if (!saved) return;

        adminAuth = JSON.parse(saved);
        showAdminDashboard([]);
        loadAdminData();
    } catch (error) {
        logoutAdmin();
    }
}

function showAdminDashboard(teams) {
    const dashboard = $('adminDashboard');
    if (!dashboard) return;

    dashboard.classList.remove('hidden');
    renderAdminTeams(Array.isArray(teams) ? teams : []);
    hideAlert('adminAlert');
    dashboard.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function logoutAdmin() {
    adminAuth = null;
    sessionStorage.removeItem('pubgAdminAuth');

    const dashboard = $('adminDashboard');
    if (dashboard) dashboard.classList.add('hidden');

    renderAdminTeams([]);
    hideAlert('adminAlert');
}

async function loadAdminData() {
    if (!adminAuth) return;

    const button = $('adminRefreshBtn');
    setButtonLoading(button, true, 'Refreshing...');

    try {
        const result = await apiCall(adminPayload({ action: 'getLeaderboard' }));

        if (!result.success) {
            throw new Error(result.message || 'Unable to load admin data.');
        }

        renderAdminTeams(result.teams || []);
        renderLiveStream(result.videoId, result.embedUrl);
        showAlert('adminAlert', 'Admin data refreshed.', 'success');
    } catch (error) {
        showAlert('adminAlert', error.message, 'error');

        if (/credentials|expired|required/i.test(error.message)) {
            logoutAdmin();
        }
    } finally {
        setButtonLoading(button, false);
    }
}

function renderAdminTeams(teams) {
    const tbody = $('adminTeamsBody');
    if (!tbody) return;

    if (!teams.length) {
        tbody.innerHTML = `
            <tr>
                <td class="table-cell text-center text-slate-400" colspan="6">No teams loaded.</td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = teams.map((team) => {
        const status = String(team.status || 'Pending');
        const active = status.toLowerCase() === 'active';

        return `
            <tr class="transition hover:bg-neon/5" data-team="${escapeAttr(team.teamName)}">
                <td class="table-cell font-black">${escapeHtml(team.teamName)}</td>
                <td class="table-cell">
                    <span class="rounded-full border px-3 py-1 text-xs font-black ${active ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200' : 'border-yellow-400/40 bg-yellow-500/10 text-yellow-200'}">
                        ${escapeHtml(status)}
                    </span>
                </td>
                <td class="table-cell">
                    <input class="field w-28" data-field="points" type="number" min="0" value="${toNumber(team.points)}">
                </td>
                <td class="table-cell">
                    <input class="field w-28" data-field="kills" type="number" min="0" value="${toNumber(team.kills)}">
                </td>
                <td class="table-cell">
                    <input class="field w-28" data-field="deaths" type="number" min="0" value="${toNumber(team.deaths)}">
                </td>
                <td class="table-cell">
                    <div class="flex flex-wrap gap-2">
                        <button class="btn-primary px-3 py-2 text-xs" data-action="save-score" type="button">Save</button>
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

    if (action === 'save-score') {
        await saveTeamScore(row, teamName, button);
    }

    if (action === 'toggle-status') {
        await toggleTeamStatus(teamName, button);
    }
}

async function saveTeamScore(row, teamName, button) {
    const payload = {
        action: 'updatePoints',
        teamName,
        points: numberField(row, 'points'),
        kills: numberField(row, 'kills'),
        deaths: numberField(row, 'deaths')
    };

    setButtonLoading(button, true, 'Saving...');

    try {
        const result = await apiCall(adminPayload(payload));

        if (!result.success) {
            throw new Error(result.message || 'Score update failed.');
        }

        renderAdminTeams(result.teams || []);
        await loadPublicData();
        showAlert('adminAlert', result.message || 'Scores updated.', 'success');
    } catch (error) {
        showAlert('adminAlert', error.message, 'error');
    } finally {
        setButtonLoading(button, false);
    }
}

async function toggleTeamStatus(teamName, button) {
    setButtonLoading(button, true, 'Updating...');

    try {
        const result = await apiCall(adminPayload({
            action: 'toggleStatus',
            teamName
        }));

        if (!result.success) {
            throw new Error(result.message || 'Status update failed.');
        }

        renderAdminTeams(result.teams || []);
        await loadPublicData();
        showAlert('adminAlert', result.message || 'Status updated.', 'success');
    } catch (error) {
        showAlert('adminAlert', error.message, 'error');
    } finally {
        setButtonLoading(button, false);
    }
}

async function handleVideoUpdate() {
    if (!adminAuth) {
        showAlert('adminAlert', 'Please login as admin first.', 'error');
        return;
    }

    const button = $('updateVideoBtn');
    const videoUrl = valueOf('videoInput');

    setButtonLoading(button, true, 'Updating...');

    try {
        const result = await apiCall(adminPayload({
            action: 'updateVideo',
            videoUrl
        }));

        if (!result.success) {
            throw new Error(result.message || 'Video update failed.');
        }

        renderLiveStream(result.videoId, result.embedUrl);
        showAlert('adminAlert', result.message || 'Live stream updated.', 'success');
    } catch (error) {
        showAlert('adminAlert', error.message, 'error');
    } finally {
        setButtonLoading(button, false);
    }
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
            countdown.textContent = 'Tournament is live';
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

function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value;
}

function setVisibility(id, visible) {
    const element = $(id);
    if (!element) return;
    element.classList.toggle('hidden', !visible);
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
