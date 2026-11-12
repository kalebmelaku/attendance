const axios = require("axios");

const BIO_URL = "http://127.0.0.1:90/iclock/api/transactions/";
const HRM_API = "https://hrmapi.srsttb.com/bioAttendance";
const TOKEN = "JWT eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ0b2tlbl90eXBlIjoiYWNjZXNzIiwiZXhwIjoxNzcyODAyNTE4LCJpYXQiOjE3NzI3MTYxMTgsImp0aSI6IjI0ODljMmJiODUwMzQwODJhZGM2ZTJhNTFkYTNmMmM5IiwidXNlcl9pZCI6MX0.c5iBdXarhSr4PoeU5nyYdJ5ynghQGuu3ijSn8xpHwgs";

// Format today's date as YYYY-MM-DD
function getTodayDate() {
    const today = new Date();
    return today.toISOString().split("T")[0];
}

async function getAllTransactions() {
    let allLogs = [];
    let nextUrl = BIO_URL;

    while (nextUrl) {
        const response = await axios.get(nextUrl, {
            headers: { Authorization: TOKEN }
        });

        allLogs = allLogs.concat(response.data.data);
        nextUrl = response.data.next;
    }

    return allLogs;
}

async function syncTodayAttendance() {
    try {
        const today = getTodayDate();
        const logs = await getAllTransactions();

        const todayLogs = logs.filter(log =>
            log.punch_time.startsWith(today)
        );

        console.log("Total today logs:", todayLogs.length);
        console.log(todayLogs)
        return
        // Send ALL punches at once
        const response = await axios.post(HRM_API, {
            data: todayLogs.map(log => ({
                emp_code: log.emp_code,
                punch_time: log.punch_time,
                punch_state: log.punch_state
            }))
        }, {
            headers: {
                Authorization: TOKEN,
                "Content-Type": "application/json"
            }
        });

        console.log(response.data);

    } catch (err) {
        console.log(err.response?.data || err.message);
    }
}

syncTodayAttendance();