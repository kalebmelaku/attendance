const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const { fork } = require("child_process");

let mainWindow = null;
let serverProcess = null;

// Enable auto-start on boot
app.setLoginItemSettings({
    openAtLogin: true,
});

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 900,
        height: 650,
        minWidth: 700,
        minHeight: 500,
        title: "Attendance Server",
        backgroundColor: "#0f1117",
        webPreferences: {
            preload: path.join(__dirname, "preload.js"),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });

    mainWindow.loadFile(path.join(__dirname, "..", "public", "index.html"));

    mainWindow.on("closed", () => {
        mainWindow = null;
    });
}

function startServer() {
    if (serverProcess) {
        return { success: false, message: "Server is already running." };
    }

    const serverPath = path.join(__dirname, "..", "server.js");

    try {
        serverProcess = fork(serverPath, [], {
            silent: true,
            stdio: ["pipe", "pipe", "pipe", "ipc"],
        });

        serverProcess.stdout.on("data", (data) => {
            const lines = data.toString().trim().split("\n");
            lines.forEach((line) => {
                if (mainWindow) {
                    mainWindow.webContents.send("server-output", {
                        type: "log",
                        text: line,
                    });
                }
            });
        });

        serverProcess.stderr.on("data", (data) => {
            const lines = data.toString().trim().split("\n");
            lines.forEach((line) => {
                if (mainWindow) {
                    mainWindow.webContents.send("server-output", {
                        type: "error",
                        text: line,
                    });
                }
            });
        });

        serverProcess.on("message", (msg) => {
            if (mainWindow) {
                mainWindow.webContents.send("server-output", {
                    type: "info",
                    text: `[IPC] ${JSON.stringify(msg)}`,
                });
            }
        });

        serverProcess.on("error", (err) => {
            if (mainWindow) {
                mainWindow.webContents.send("server-output", {
                    type: "error",
                    text: `Process error: ${err.message}`,
                });
            }
            serverProcess = null;
        });

        serverProcess.on("exit", (code, signal) => {
            const msg = `Server exited (code: ${code}, signal: ${signal})`;
            if (mainWindow) {
                mainWindow.webContents.send("server-output", {
                    type: signal ? "error" : "info",
                    text: msg,
                });
                mainWindow.webContents.send("server-status", {
                    running: false,
                });
            }
            serverProcess = null;
        });

        if (mainWindow) {
            mainWindow.webContents.send("server-status", { running: true });
        }

        return { success: true, message: "Server started." };
    } catch (err) {
        return { success: false, message: err.message };
    }
}

function stopServer() {
    if (!serverProcess) {
        return { success: false, message: "Server is not running." };
    }

    try {
        serverProcess.kill("SIGTERM");
        // Force kill after 5 seconds if it doesn't stop
        const forceKillTimeout = setTimeout(() => {
            if (serverProcess) {
                serverProcess.kill("SIGKILL");
            }
        }, 5000);

        serverProcess.on("exit", () => {
            clearTimeout(forceKillTimeout);
        });

        return { success: true, message: "Server stopping..." };
    } catch (err) {
        return { success: false, message: err.message };
    }
}

// IPC handlers
ipcMain.handle("start-server", () => {
    const result = startServer();
    return result;
});

ipcMain.handle("stop-server", () => {
    const result = stopServer();
    return result;
});

ipcMain.handle("get-server-status", () => {
    return { running: serverProcess !== null };
});

app.whenReady().then(() => {
    createWindow();

    // Auto-start server when app launches
    mainWindow.webContents.on("did-finish-load", () => {
        const result = startServer();
        if (result.success) {
            console.log("Server auto-started.");
        } else {
            console.error("Server auto-start failed:", result.message);
        }
    });

    app.on("activate", () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

app.on("window-all-closed", () => {
    if (serverProcess) {
        serverProcess.kill("SIGTERM");
        serverProcess = null;
    }
    if (process.platform !== "darwin") {
        app.quit();
    }
});

app.on("before-quit", () => {
    if (serverProcess) {
        serverProcess.kill("SIGTERM");
        serverProcess = null;
    }
});
