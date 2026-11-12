const Zkteco = require("zkteco-js");
const axios = require("axios");
const HRM_API = "https://fmsapi.drhibistpedriatician.com/api/attendance";
const POLL_INTERVAL_MS = 3600000; // 1 hour
const RECONNECT_INTERVAL_MS = 30000; // Retry connection every 30s after disconnect

const sentSn = new Set();

const getDateString = (date) => {
    const d = new Date(date);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const formatDate = (date) => {
    const d = new Date(date);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

async function connectDevice() {
    const zk = new Zkteco("192.168.1.201", 4370, 5000, 4000);
    console.log("Connecting to ZKTeco device...");
    await zk.createSocket();
    console.log("Connected to ZKTeco device");
    return zk;
}

async function fetchAndSendAttendance(zk) {
    try {
        const logs = await zk.getAttendances();
        const records = Array.isArray(logs) ? logs : logs.data;

        if (!Array.isArray(records) || records.length === 0) {
            console.log(`${new Date().toISOString()} - No attendance records found.`);
            return;
        }

        const newRecords = records.filter(log => !sentSn.has(log.sn));

        if (newRecords.length === 0) {
            console.log(`${new Date().toISOString()} - No new attendance records.`);
            return;
        }

        const today = new Date();
        const todayStr = getDateString(today);
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayStr = getDateString(yesterday);

        const attendanceRecords = [];
        newRecords.forEach(log => {
            const recordDate = getDateString(log.record_time);
            if (recordDate === todayStr || recordDate === yesterdayStr) {
                attendanceRecords.push(log);
            } else {
                sentSn.add(log.sn);
            }
        });

        if (attendanceRecords.length === 0) {
            console.log(`${new Date().toISOString()} - No new records for today or yesterday.`);
            return;
        }

        const response = await axios.post(HRM_API, {
            data: attendanceRecords.map(log => ({
                emp_code: log.user_id,
                punch_time: formatDate(log.record_time),
                punch_state: String(log.state)
            }))
        }, {
            headers: { "Content-Type": "application/json" }
        });

        attendanceRecords.forEach(log => sentSn.add(log.sn));
        console.log(`${new Date().toISOString()} - Sent ${attendanceRecords.length} record(s). API:`, response.data);

    } catch (err) {
        if (err.code === "ECONNRESET" || err.code === "EPIPE" || err.message?.includes("socket")) {
            console.error(`${new Date().toISOString()} - Device connection lost. Reconnecting...`);
            throw err;
        }
        console.error(`${new Date().toISOString()} - Error in attendance sync:`, err.response?.data || err.message);
    }
}

async function startPolling(zk) {
    console.log("Fetching initial attendance data...");
    try {
        await fetchAndSendAttendance(zk);
    } catch {
        zk = await connectDevice();
    }

    setInterval(async () => {
        try {
            await fetchAndSendAttendance(zk);
        } catch {
            zk = await reconnectLoop();
        }
    }, POLL_INTERVAL_MS);
}

// Retry reconnection in a loop until successful (handles sleep/wake)
async function reconnectLoop() {
    let attempt = 1;
    while (true) {
        try {
            console.log(`${new Date().toISOString()} - Reconnection attempt ${attempt}...`);
            const zk = await connectDevice();
            console.log(`${new Date().toISOString()} - Reconnected successfully.`);
            return zk;
        } catch (err) {
            console.error(`${new Date().toISOString()} - Reconnection attempt ${attempt} failed:`, err.message);
            attempt++;
            await new Promise(resolve => setTimeout(resolve, RECONNECT_INTERVAL_MS));
        }
    }
}

async function main() {
    let zk;
    try {
        zk = await connectDevice();
        await startPolling(zk);
        console.log(`Server running. Polling every 1 hour...`);
        console.log(`Auto-reconnect every 30s if connection drops.`);

        process.on("SIGINT", () => {
            console.log("\nShutting down...");
            process.exit(0);
        });
        process.on("SIGTERM", () => {
            console.log("\nShutting down...");
            process.exit(0);
        });
    } catch (err) {
        console.error("Fatal error:", err.message);
        process.exit(1);
    }
}

main();
