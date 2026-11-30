
(() => {
    "use strict";

    const core = window.CineOSCore;
    const $ = id => document.getElementById(id);

    const statusEl = $("kernel-status");
    const callCountEl = $("system-call-count");
    const logCountEl = $("kernel-log-count");
    const modeEl = $("kernel-mode");
    const logContainer = $("kernel-log-container");
    const runButton = $("run-diagnostics");
    const refreshButton = $("refresh-kernel-logs");

    const diagnosticRows = [
        ...document.querySelectorAll(".diagnostic-item")
    ];

    if (!core) {
        statusEl.textContent = "OFFLINE";
        logContainer.textContent =
            "CineOSCore not found. Check os-core.js path.";
        runButton.disabled = true;
        return;
    }

    function render() {
        const logs = core.getLogs() || [];

        logCountEl.textContent = logs.length;

        callCountEl.textContent = logs.filter(log =>
            String(log.message || "").startsWith("System Call:")
        ).length;

        const status = core.getStatus();

        statusEl.textContent = "ACTIVE";
        modeEl.textContent = status.mode || "USER";

        if (!logs.length) {
            logContainer.innerHTML =
                '<p class="kernel-empty">Waiting for kernel activity...</p>';
            return;
        }

        logContainer.replaceChildren();

        [...logs].reverse().forEach(log => {
            const entry = document.createElement("div");
            entry.className = "kernel-log-entry";

            const time = document.createElement("span");
            time.className = "kernel-log-time";
            time.textContent = log.time || "--:--:--";

            const mode = document.createElement("span");
            mode.className = "kernel-log-mode";
            mode.textContent = log.mode || "SYSTEM";

            const message = document.createElement("span");
            message.className = "kernel-log-message";
            message.textContent = log.message || "";

            entry.append(time, mode, message);
            logContainer.appendChild(entry);
        });
    }

    function setDiagnostic(name, result, message = "") {
        const row = diagnosticRows.find(item =>
            item.querySelector("span")?.textContent.trim() === name
        );

        const output = row?.querySelector(".diagnostic-status");

        if (!output) return;

        output.textContent = result;
        output.className =
            "diagnostic-status " +
            result.toLowerCase().replaceAll(" ", "-");

        output.title = message;
    }

    function check(condition, message) {
        if (!condition) {
            throw new Error(message);
        }
    }

    function systemCall(name, ...args) {
        return core.systemCall(name, ...args);
    }

    function findProcess(pid) {
        return core.getProcesses().find(p => p.pid === pid);
    }

    async function test(name, action) {
        setDiagnostic(name, "TESTING");
        render();

        try {
            const message = await action();

            setDiagnostic(name, "PASS", message || "");
        } catch (error) {
            console.error(name + " failed:", error);

            setDiagnostic(name, "FAIL", error.message);
        }

        render();
    }

    async function runDiagnostics() {
        runButton.disabled = true;

        const names = [
            "CREATE_PROCESS",
            "TERMINATE_PROCESS",
            "CREATE_THREAD",
            "IO_REQUEST"
        ];

        names.forEach(name =>
            setDiagnostic(name, "NOT TESTED")
        );

        let processForTermination = null;
        let processForIO = null;

        // TEST 1: CREATE_PROCESS
        await test("CREATE_PROCESS", () => {
            processForTermination = systemCall(
                "CREATE_PROCESS",
                "Diagnostic Process",
                {
                    priority: -999,
                    cpuBurst: 3,
                    ioBurst: 2
                }
            );

            check(
                processForTermination &&
                findProcess(processForTermination.pid),
                "Process was not created."
            );

            return "Diagnostic process created successfully.";
        });

        // TEST 2: CREATE_THREAD
        await test("CREATE_THREAD", () => {
            check(
                processForTermination,
                "No diagnostic process available."
            );

            const thread = systemCall(
                "CREATE_THREAD",
                processForTermination.pid,
                "Diagnostic Worker"
            );

            check(
                thread &&
                core.getThreads().some(t => t.tid === thread.tid),
                "Thread was not created."
            );

            return "Diagnostic Worker created successfully.";
        });

        // TEST 3: TERMINATE_PROCESS
        await test("TERMINATE_PROCESS", () => {
            check(
                processForTermination,
                "No diagnostic process available."
            );

            const result = systemCall(
                "TERMINATE_PROCESS",
                processForTermination.pid
            );

            check(
                result === true &&
                findProcess(processForTermination.pid)?.state === "TERMINATED",
                "Process did not reach TERMINATED state."
            );

            return "Diagnostic process terminated successfully.";
        });

        // TEST 4: IO_REQUEST
        await test("IO_REQUEST", () => {
            processForIO = systemCall(
                "CREATE_PROCESS",
                "Diagnostic I/O Process",
                {
                    priority: -999999,
                    cpuBurst: 3,
                    ioBurst: 2
                }
            );

            check(
                processForIO,
                "Could not create the I/O test process."
            );

            // Release the CPU if another process is running.
            let running = core.getProcesses().find(
                p => p.state === "RUNNING"
            );

            if (running) {
                systemCall("YIELD", running.pid);
            } else {
                systemCall("SCHEDULE_CPU");
            }

            const ioProcess = findProcess(processForIO.pid);

            check(
                ioProcess?.state === "RUNNING",
                "Scheduler did not assign the CPU to the I/O test process."
            );

            const result = systemCall(
                "IO_REQUEST",
                processForIO.pid,
                "Diagnostic Storage"
            );

            check(
                result === true &&
                findProcess(processForIO.pid)?.state === "WAITING",
                "I/O request did not move the process to WAITING."
            );

            // Clean up the diagnostic process.
            systemCall(
                "TERMINATE_PROCESS",
                processForIO.pid
            );

            return "I/O request succeeded; process entered WAITING state.";
        });

        render();
        runButton.disabled = false;
    }

    runButton.addEventListener("click", runDiagnostics);

    refreshButton.addEventListener("click", () => {
    render();
});

render();
})();
