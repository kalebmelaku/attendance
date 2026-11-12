// ── DOM References ──
const terminal = document.getElementById("terminal");
const lineCount = document.getElementById("lineCount");
const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const clearBtn = document.getElementById("clearBtn");
const statusBadge = document.getElementById("statusBadge");
const statusDot = document.getElementById("statusDot");
const statusText = document.getElementById("statusText");

let lineCounter = 0;

// Button innerHTML templates
const START_BTN_HTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
        <polygon points="5,3 19,12 5,21"/>
    </svg>
    Start Server
`;

const STOP_BTN_HTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
        <rect x="6" y="6" width="12" height="12" rx="2"/>
    </svg>
    Stop Server
`;

function createSpinnerHTML(text) {
    return `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" class="spin">
            <path d="M12,4V2A10,10,0,0,0,2,12h2A8,8,0,0,1,12,4Z"/>
        </svg>
        ${text}
    `;
}

// ── Format ISO timestamp to HH:MM:SS ──
function formatTime(isoStr) {
    if (!isoStr) {
        const now = new Date();
        return String(now.getHours()).padStart(2, "0") + ":" +
               String(now.getMinutes()).padStart(2, "0") + ":" +
               String(now.getSeconds()).padStart(2, "0");
    }
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return isoStr.split("T")[1]?.slice(0, 8) || isoStr;
    return String(d.getHours()).padStart(2, "0") + ":" +
           String(d.getMinutes()).padStart(2, "0") + ":" +
           String(d.getSeconds()).padStart(2, "0");
}

// ── Add a line to the terminal ──
function addTerminalLine(type, text) {
    const welcomes = terminal.querySelectorAll(".terminal-welcome");
    if (welcomes.length > 0 && type !== "welcome") {
        welcomes.forEach((el) => el.remove());
    }

    const line = document.createElement("div");
    line.className = `term-line ${type}`;

    let displayText = text;
    let ts = null;

    const tsMatch = text.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)\s*-\s*(.*)/);
    if (tsMatch) {
        ts = formatTime(tsMatch[1]);
        displayText = tsMatch[2];
    }

    const simpleMatch = text.match(/^(Server\s|Connected|Connecting|Fetching|No\s|Sent\s|Attendance|Auto-reconnect|Reconnection)/);
    if (simpleMatch) {
        ts = formatTime();
    }

    if (ts) {
        const tsSpan = document.createElement("span");
        tsSpan.className = "timestamp";
        tsSpan.textContent = ts;
        line.appendChild(tsSpan);
    }

    const textSpan = document.createElement("span");
    textSpan.className = "line-text";

    if (type === "log") {
        if (displayText.includes("Error") || displayText.includes("Failed") || displayText.includes("lost") || displayText.includes("failed")) {
            textSpan.style.color = "var(--accent-red)";
        } else if (displayText.includes("Connected") || displayText.includes("Sent") || displayText.includes("success") || displayText.includes("Reconnected")) {
            textSpan.style.color = "var(--accent-green)";
        } else if (displayText.includes("Running") || displayText.includes("running")) {
            textSpan.style.color = "var(--accent-green)";
        } else if (displayText.includes("No") || displayText.includes("Shutting")) {
            textSpan.style.color = "var(--text-secondary)";
        }
    }

    textSpan.textContent = displayText;
    line.appendChild(textSpan);

    terminal.appendChild(line);
    terminal.scrollTop = terminal.scrollHeight;

    lineCounter++;
    lineCount.textContent = `${lineCounter} lines`;
}

// ── Update UI state ──
function setServerState(running) {
    if (running) {
        startBtn.disabled = true;
        startBtn.innerHTML = START_BTN_HTML;
        stopBtn.disabled = false;
        stopBtn.innerHTML = STOP_BTN_HTML;
        statusBadge.className = "status-badge running";
        statusText.textContent = "Running";
    } else {
        startBtn.disabled = false;
        startBtn.innerHTML = START_BTN_HTML;
        stopBtn.disabled = true;
        stopBtn.innerHTML = STOP_BTN_HTML;
        statusBadge.className = "status-badge stopped";
        statusText.textContent = "Stopped";
    }
}

// ── Event Listeners ──
startBtn.addEventListener("click", async () => {
    startBtn.disabled = true;
    startBtn.innerHTML = createSpinnerHTML("Starting...");

    const result = await window.electronAPI.startServer();

    if (!result.success) {
        addTerminalLine("error", result.message);
        startBtn.disabled = false;
        startBtn.innerHTML = START_BTN_HTML;
    }
    // On success, setServerState (called by server-status event) restores the button
});

stopBtn.addEventListener("click", async () => {
    stopBtn.disabled = true;
    stopBtn.innerHTML = createSpinnerHTML("Stopping...");

    const result = await window.electronAPI.stopServer();

    if (!result.success) {
        addTerminalLine("error", result.message);
        stopBtn.disabled = false;
        stopBtn.innerHTML = STOP_BTN_HTML;
    }
    // On success, the server exit event triggers server-status { running: false },
    // which calls setServerState(false) and restores the buttons
});

clearBtn.addEventListener("click", () => {
    terminal.innerHTML = `
        <div class="terminal-welcome">
            <span class="welcome-icon">&#9654;</span>
            Attendance Server Monitor v1.0
        </div>
        <div class="terminal-welcome">
            <span class="welcome-icon">&#9654;</span>
            Press <span class="highlight">Start Server</span> to begin
        </div>
    `;
    lineCounter = 0;
    lineCount.textContent = "0 lines";
});

// ── IPC Listeners ──
window.electronAPI.onServerOutput((data) => {
    addTerminalLine(data.type, data.text);
});

window.electronAPI.onServerStatus((data) => {
    setServerState(data.running);
    if (data.running) {
        addTerminalLine("success", "Server is now running. Polling every hour...");
    } else {
        addTerminalLine("info", "Server has stopped.");
    }
});

// ── Check initial status on load ──
window.electronAPI.getServerStatus().then((status) => {
    setServerState(status.running);
});

// ── Spin animation for buttons ──
const style = document.createElement("style");
style.textContent = `
    @keyframes spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
    }
    .spin {
        animation: spin 1s linear infinite;
    }
`;
document.head.appendChild(style);
