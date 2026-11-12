const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
    startServer: () => ipcRenderer.invoke("start-server"),
    stopServer: () => ipcRenderer.invoke("stop-server"),
    getServerStatus: () => ipcRenderer.invoke("get-server-status"),

    onServerOutput: (callback) => {
        const listener = (_event, data) => callback(data);
        ipcRenderer.on("server-output", listener);
        return () => ipcRenderer.removeListener("server-output", listener);
    },

    onServerStatus: (callback) => {
        const listener = (_event, data) => callback(data);
        ipcRenderer.on("server-status", listener);
        return () => ipcRenderer.removeListener("server-status", listener);
    },
});
