const CineOSCore = (() => {

            let nextPID = 1001;
            let nextTID = 2001;

            let processTable = [];
            let threadTable = [];
            let kernelLogs = [];
            let resourceTable = defaultResources();

            let currentMode = "USER";
            let currentProcess = null;

            const OS_STORAGE_KEY = "cineosOSState";

            // ======================================
            // BASIC HELPERS
            // ======================================

            function findProcess(pid) {
                return processTable.find(p => p.pid === pid);
            }

            function findThread(tid) {
                return threadTable.find(t => t.tid === tid);
            }

            function log(message) {
                kernelLogs.push({
                    time: new Date().toLocaleTimeString(),
                    mode: currentMode,
                    message: message
                });
            }

            // ======================================
            // OS STATE PERSISTENCE
            // ======================================

            function saveState() {
                try {
                    kernelLogs = kernelLogs.slice(-300);

                    const state = {
                        nextPID,
                        nextTID,
                        processTable,
                        threadTable,
                        kernelLogs,
                        resourceTable
                    };

                    localStorage.setItem(
                        OS_STORAGE_KEY,
                        JSON.stringify(state)
                    );

                } catch (error) {
                    console.error("CineOS: Failed to save OS state.", error);
                }
            }

            function loadState() {
                try {
                    const savedState = JSON.parse(
                        localStorage.getItem(OS_STORAGE_KEY)
                    );

                    if (!savedState) return;

                    nextPID = savedState.nextPID ?? nextPID;
                    nextTID = savedState.nextTID ?? nextTID;

                    processTable = Array.isArray(savedState.processTable)
                        ? savedState.processTable
                        : [];

                    threadTable = Array.isArray(savedState.threadTable)
                        ? savedState.threadTable
                        : [];

                    kernelLogs = Array.isArray(savedState.kernelLogs)
                        ? savedState.kernelLogs
                        : [];

                    resourceTable = Array.isArray(savedState.resourceTable)
                        ? savedState.resourceTable
                        : defaultResources();

                    // Recover RUNNING processes after refresh
                    processTable.forEach(process => {

                        if (process.state === "RUNNING") {

                            process.state = "READY";

                            process.threadIDs.forEach(tid => {

                                const thread = findThread(tid);

                                if (thread && thread.state === "RUNNING") {
                                    thread.state = "READY";
                                }

                            });
                        }

                    });

                    currentMode = "USER";
                    currentProcess = null;

                } catch (error) {
                    console.error("CineOS: Failed to load OS state.", error);
                }
            }

            // ======================================
            // KERNEL MODE
            // ======================================

            function enterKernel(callName, action) {

                const previousMode = currentMode;

                currentMode = "KERNEL";

                log("Entering Kernel Mode");
                log("System Call: " + callName);

                try {
                    return action();

                } finally {

                    log("Returning to User Mode");

                    currentMode = previousMode;

                    saveState();
                }
            }

            // ======================================
            // PROCESS STATE MANAGEMENT
            // ======================================

            function changeState(process, newState) {

                const oldState = process.state;

                process.state = newState;

                process.threadIDs.forEach(tid => {

                    const thread = findThread(tid);

                    if (
                        thread &&
                        thread.state !== "TERMINATED" &&
                        thread.waitingFor === null
                    ) {
                        thread.state = newState;
                    }

                });

                log(
                    process.name + ": " +
                    oldState + " -> " + newState
                );
            }

            // ======================================
            // THREAD MANAGEMENT
            // ======================================

            function createThread(pid, name) {

                const process = findProcess(pid);

                if (!process || process.state === "TERMINATED") {
                    log("Cannot create thread: Process unavailable");
                    return null;
                }

                const thread = {

                    tid: nextTID++,
                    pid: pid,
                    name: name,

                    state: process.state,
                    waitingFor: null,

                    sharedResources: [...process.sharedResources],
                    privateResources: ["Stack", "Registers"]

                };

                threadTable.push(thread);
                process.threadIDs.push(thread.tid);

                log("Thread created: " + name);

                return thread;
            }

            function joinThread(waitingTID, targetTID) {

                const waitingThread = findThread(waitingTID);
                const targetThread = findThread(targetTID);

                if (!waitingThread || !targetThread) {
                    log("Join failed: Thread not found");
                    return false;
                }

                if (
                    waitingThread.state === "TERMINATED" ||
                    targetThread.state === "TERMINATED"
                ) {
                    return false;
                }

                if (waitingTID === targetTID) {
                    log("A thread cannot join itself");
                    return false;
                }

                if (waitingThread.waitingFor !== null) {
                    log("Thread is already waiting");
                    return false;
                }

                waitingThread.state = "WAITING";
                waitingThread.waitingFor = targetTID;

                log(
                    waitingThread.name +
                    " is waiting for " +
                    targetThread.name
                );

                return true;
            }

            function finishThread(tid) {

                const thread = findThread(tid);

                if (!thread || thread.state === "TERMINATED") {
                    return false;
                }

                thread.state = "TERMINATED";

                log("Thread terminated: " + thread.name);

                threadTable.forEach(waiter => {

                    if (waiter.waitingFor === tid) {

                        const owner = findProcess(waiter.pid);

                        waiter.waitingFor = null;

                        if (owner && owner.state !== "TERMINATED") {
                            waiter.state = owner.state;
                        }

                        log("Joined thread resumed: " + waiter.name);
                    }

                });

                return true;
            }

            // ======================================
            // PROCESS CREATION
            // ======================================

            function createProcess(name, options = {}) {

                let parent = null;

                if (options.parentPID != null) {

                    parent = findProcess(options.parentPID);

                    if (!parent || parent.state === "TERMINATED") {
                        log("Process creation failed: Invalid parent");
                        return null;
                    }

                }

                const cpuBurst = Math.max(
                    1,
                    Number(options.cpuBurst ?? 5)
                );

                const ioBurst = Math.max(
                    0,
                    Number(options.ioBurst ?? 2)
                );

                const process = {

                    pid: nextPID++,
                    name: name,
                    state: "NEW",

                    priority: Number(options.priority ?? 1),
                    arrival: Number(options.arrival ?? processTable.length),

                    cpuBurst: cpuBurst,
                    ioBurst: ioBurst,

                    remainingTime: cpuBurst,
                    remainingIO: 0,

                    registers: {
                        PC: 0,
                        AX: 0,
                        BX: 0
                    },

                    parentPID: parent ? parent.pid : null,
                    childPIDs: [],
                    threadIDs: [],

                    pendingIO: null,

                    // Deadlock detection: exclusive resources
                    heldResources: [],
                    waitingResource: null,

                    sharedResources: [
                        "Code",
                        "Data",
                        "Open Files"
                    ]

                };

                processTable.push(process);

                if (parent) {
                    parent.childPIDs.push(process.pid);
                }

                log("Process created: " + name);

                changeState(process, "READY");

                createThread(process.pid, "Main Thread");

                return process;
            }

            // ======================================
            // CPU SCHEDULER
            // Priority Scheduling + FCFS
            // ======================================

            function scheduleNextProcess() {

                if (currentProcess !== null) {
                    log("CPU Scheduler: CPU is currently occupied");
                    return null;
                }

                const readyProcesses = processTable
                    .filter(process => process.state === "READY")
                    .sort((a, b) => {

                        // Lower priority number = higher priority
                        const priorityDifference =
                            a.priority - b.priority;

                        if (priorityDifference !== 0) {
                            return priorityDifference;
                        }

                        // Same priority = First Come, First Served
                        const arrivalDifference =
                            a.arrival - b.arrival;

                        if (arrivalDifference !== 0) {
                            return arrivalDifference;
                        }

                        return a.pid - b.pid;
                    });

                if (readyProcesses.length === 0) {
                    log("CPU Scheduler: No READY processes available");
                    return null;
                }

                const selectedProcess = readyProcesses[0];

                log(
                    "CPU Scheduler selected: " +
                    selectedProcess.name +
                    " (PID: " + selectedProcess.pid +
                    ", Priority: " + selectedProcess.priority + ")"
                );

                runProcess(selectedProcess.pid);

                return selectedProcess;
            }

            // ======================================
            // PROCESS TERMINATION
            // ======================================

            function terminateProcess(pid) {

                const process = findProcess(pid);

                if (!process || process.state === "TERMINATED") {
                    log("Cannot terminate: Process unavailable");
                    return false;
                }

                changeState(process, "TERMINATED");

                if (currentProcess === process) {
                    currentProcess = null;
                }

                process.threadIDs.forEach(tid => {

                    const thread = findThread(tid);

                    if (thread) {
                        thread.state = "TERMINATED";
                        thread.waitingFor = null;
                    }

                });

                threadTable.forEach(waiter => {

                    if (process.threadIDs.includes(waiter.waitingFor)) {

                        const owner = findProcess(waiter.pid);

                        waiter.waitingFor = null;

                        if (owner && owner.state !== "TERMINATED") {
                            waiter.state = owner.state;
                        }

                    }

                });

                log("Process terminated: " + process.name);

                cleanupResources(process);

                // Automatically select the next process
                scheduleNextProcess();

                return true;
            }

            // ======================================
            // CPU MANAGEMENT
            // ======================================

            function runProcess(pid) {

                const process = findProcess(pid);

                if (!process || process.state !== "READY") {
                    log("Cannot dispatch: Process is not READY");
                    return false;
                }

                if (currentProcess !== null) {
                    log("CPU is already occupied");
                    return false;
                }

                currentProcess = process;

                changeState(process, "RUNNING");

                log("CPU assigned to " + process.name);

                return true;
            }

            function executeCPU(pid, units = 1) {

                const process = findProcess(pid);

                if (
                    !process ||
                    process !== currentProcess ||
                    process.state !== "RUNNING"
                ) {
                    log("CPU execution failed: Process is not running");
                    return false;
                }

                units = Math.max(1, Number(units));

                const executed = Math.min(
                    units,
                    process.remainingTime
                );

                process.remainingTime -= executed;
                process.registers.PC += executed;

                log(
                    process.name +
                    " executed " + executed +
                    " CPU unit(s). Remaining: " +
                    process.remainingTime
                );

                if (process.remainingTime <= 0) {

                    log("CPU burst completed: " + process.name);

                    currentProcess = null;

                    terminateProcess(pid);
                }

                return true;
            }

            function yieldCPU(pid) {

                const process = findProcess(pid);

                if (
                    !process ||
                    process !== currentProcess ||
                    process.state !== "RUNNING"
                ) {
                    log("Yield failed: Process is not running");
                    return false;
                }

                changeState(process, "READY");

                currentProcess = null;

                log(process.name + " voluntarily released the CPU");

                scheduleNextProcess();

                return true;
            }

            // ======================================
            // I/O MANAGEMENT
            // ======================================

            function requestIO(pid, device) {

                const process = findProcess(pid);

                if (
                    !process ||
                    process !== currentProcess ||
                    process.state !== "RUNNING"
                ) {
                    log("I/O request failed: Process is not running");
                    return false;
                }

                process.pendingIO = device || "I/O Device";
                process.remainingIO = process.ioBurst;

                changeState(process, "WAITING");

                currentProcess = null;

                log("I/O requested: " + process.pendingIO);

                if (process.remainingIO <= 0) {

                    process.pendingIO = null;

                    changeState(process, "READY");

                    log("I/O completed for " + process.name);
                }

                // Give the CPU to another READY process
                scheduleNextProcess();

                return true;
            }

            function advanceIO(pid, units = 1) {

                const process = findProcess(pid);

                if (
                    !process ||
                    process.state !== "WAITING" ||
                    process.pendingIO === null
                ) {
                    log("I/O progress failed: Process is not waiting");
                    return false;
                }

                units = Math.max(1, Number(units));

                process.remainingIO = Math.max(
                    0,
                    process.remainingIO - units
                );

                log(
                    process.name +
                    " I/O progress. Remaining: " +
                    process.remainingIO
                );

                if (process.remainingIO === 0) {

                    process.pendingIO = null;

                    changeState(process, "READY");

                    log("I/O completed for " + process.name);

                    scheduleNextProcess();
                }

                return true;
            }

            function completeIO(pid) {

                const process = findProcess(pid);

                if (
                    !process ||
                    process.state !== "WAITING" ||
                    process.pendingIO === null
                ) {
                    return false;
                }

                process.remainingIO = 0;
                process.pendingIO = null;

                changeState(process, "READY");

                log("I/O completed for " + process.name);

                scheduleNextProcess();

                return true;
            }

            // ======================================
            // RESOURCE MANAGEMENT + DEADLOCK DETECTION
            // Single-instance, exclusive resources.
            // Detection uses a wait-for graph:
            //   P -> Q  means P waits for a resource Q holds.
            // A cycle in that graph is a deadlock.
            // ======================================

            function defaultResources() {
                return [
                    { id: "R1", name: "Seat Database",    holder: null, waitQueue: [] },
                    { id: "R2", name: "Payment Gateway",  holder: null, waitQueue: [] },
                    { id: "R3", name: "Ticket Printer",   holder: null, waitQueue: [] },
                    { id: "R4", name: "Booking Log",      holder: null, waitQueue: [] }
                ];
            }

            function findResource(id) {
                return resourceTable.find(r => r.id === id);
            }

            // Give a free resource to the next live process in line.
            function grantNext(resource) {

                while (resource.waitQueue.length > 0) {

                    const next = findProcess(resource.waitQueue.shift());

                    if (!next || next.state === "TERMINATED") continue;

                    resource.holder = next.pid;
                    next.heldResources = next.heldResources || [];
                    next.heldResources.push(resource.id);
                    next.waitingResource = null;

                    log(resource.name + " granted to " + next.name);

                    if (next.state === "WAITING" && next.pendingIO === null) {
                        changeState(next, "READY");
                    }

                    return next;
                }

                resource.holder = null;
                return null;
            }

            // Returns "GRANTED", "BLOCKED", or false.
            function requestResource(pid, resourceID) {

                const process = findProcess(pid);
                const resource = findResource(resourceID);

                if (!process || process.state === "TERMINATED") {
                    log("Resource request failed: Process unavailable");
                    return false;
                }

                if (!resource) {
                    log("Resource request failed: Unknown resource");
                    return false;
                }

                if (process.state === "WAITING") {
                    log("Resource request failed: " + process.name + " is already blocked");
                    return false;
                }

                process.heldResources = process.heldResources || [];

                if (resource.holder === pid) {
                    log(process.name + " already holds " + resource.name);
                    return "GRANTED";
                }

                if (resource.holder === null) {
                    resource.holder = pid;
                    process.heldResources.push(resource.id);
                    log(resource.name + " granted to " + process.name);
                    return "GRANTED";
                }

                // Resource is busy: the process blocks.
                const holder = findProcess(resource.holder);
                const wasRunning = currentProcess === process;

                resource.waitQueue.push(pid);
                process.waitingResource = resource.id;

                changeState(process, "WAITING");

                if (wasRunning) currentProcess = null;

                log(
                    process.name + " is blocked waiting for " +
                    resource.name + " (held by " +
                    (holder ? holder.name : "unknown") + ")"
                );

                scheduleNextProcess();

                return "BLOCKED";
            }

            function releaseResource(pid, resourceID) {

                const process = findProcess(pid);
                const resource = findResource(resourceID);

                if (!process || !resource || resource.holder !== pid) {
                    log("Release failed: Process does not hold that resource");
                    return false;
                }

                process.heldResources = (process.heldResources || [])
                    .filter(id => id !== resource.id);

                log(process.name + " released " + resource.name);

                grantNext(resource);
                scheduleNextProcess();

                return true;
            }

            // Called when a process ends: free what it holds, leave queues.
            function cleanupResources(process) {

                resourceTable.forEach(resource => {

                    resource.waitQueue = resource.waitQueue.filter(
                        id => id !== process.pid
                    );

                    if (resource.holder === process.pid) {
                        log(process.name + " released " + resource.name + " (terminated)");
                        grantNext(resource);
                    }
                });

                process.heldResources = [];
                process.waitingResource = null;
            }

            function analyzeDeadlock() {

                const edges = [];
                const waitFor = {};

                processTable.forEach(p => {

                    if (p.state === "TERMINATED" || !p.waitingResource) return;

                    const resource = findResource(p.waitingResource);

                    if (resource && resource.holder !== null && resource.holder !== p.pid) {
                        edges.push({
                            from: p.pid,
                            to: resource.holder,
                            resource: resource.id
                        });

                        (waitFor[p.pid] = waitFor[p.pid] || []).push(resource.holder);
                    }
                });

                const cycles = [];
                const visit = {};

                function dfs(node, path) {

                    visit[node] = 1;
                    path.push(node);

                    (waitFor[node] || []).forEach(next => {

                        if (visit[next] === 1) {
                            cycles.push(path.slice(path.indexOf(next)));
                        } else if (!visit[next]) {
                            dfs(next, path);
                        }
                    });

                    path.pop();
                    visit[node] = 2;
                }

                Object.keys(waitFor).forEach(key => {
                    const pid = Number(key);
                    if (!visit[pid]) dfs(pid, []);
                });

                const involved = [...new Set(cycles.flat())];

                if (cycles.length > 0) {
                    log(
                        "DEADLOCK DETECTED: " +
                        cycles.map(c => c.concat(c[0]).join(" -> ")).join(" | ")
                    );
                } else {
                    log("Deadlock check: no deadlock found");
                }

                return {
                    deadlocked: cycles.length > 0,
                    cycles,
                    involved,
                    edges
                };
            }

            // Recovery: end one process in the first cycle.
            // Victim = lowest priority (highest number); newest PID breaks ties.
            function resolveDeadlock() {

                const report = analyzeDeadlock();

                if (!report.deadlocked) return null;

                const victim = report.cycles[0]
                    .map(findProcess)
                    .sort((a, b) =>
                        b.priority - a.priority || b.pid - a.pid
                    )[0];

                log("Deadlock recovery: terminating victim " + victim.name);

                terminateProcess(victim.pid);

                return victim;
            }

            // ======================================
            // SYSTEM CALL CENTER
            // ======================================

            function systemCall(callName, ...args) {

                const calls = {

                    CREATE_PROCESS: () => createProcess(...args),
                    TERMINATE_PROCESS: () => terminateProcess(...args),

                    CREATE_THREAD: () => createThread(...args),
                    JOIN_THREAD: () => joinThread(...args),
                    FINISH_THREAD: () => finishThread(...args),

                    DISPATCH: () => runProcess(...args),
                    SCHEDULE_CPU: () => scheduleNextProcess(),

                    CPU_EXECUTE: () => executeCPU(...args),
                    YIELD: () => yieldCPU(...args),

                    IO_REQUEST: () => requestIO(...args),
                    IO_ADVANCE: () => advanceIO(...args),
                    IO_COMPLETE: () => completeIO(...args),

                    REQUEST_RESOURCE: () => requestResource(...args),
                    RELEASE_RESOURCE: () => releaseResource(...args),
                    DETECT_DEADLOCK: () => analyzeDeadlock(),
                    RESOLVE_DEADLOCK: () => resolveDeadlock()

                };

                if (!calls[callName]) {
                    log("Unknown system call: " + callName);
                    saveState();
                    return null;
                }

                return enterKernel(callName, calls[callName]);
            }

            // ======================================
            // INITIALIZE SAVED OS STATE
            // ======================================

            loadState();

            // ======================================
            // PUBLIC OS INTERFACE
            // ======================================

            return {

                systemCall,

                runProcess: pid =>
                    enterKernel("DISPATCH", () => runProcess(pid)),

                scheduleNextProcess: () =>
                    enterKernel("SCHEDULE_CPU", scheduleNextProcess),

                executeCPU: (pid, units) =>
                    enterKernel("CPU_EXECUTE", () => executeCPU(pid, units)),

                completeIO: pid =>
                    enterKernel("IO_COMPLETE", () => completeIO(pid)),

                advanceIO: (pid, units) =>
                    enterKernel("IO_ADVANCE", () => advanceIO(pid, units)),

                finishThread: tid =>
                    enterKernel("FINISH_THREAD", () => finishThread(tid)),

                getProcesses: () => processTable,
                getThreads: () => threadTable,
                getLogs: () => kernelLogs,
                getResources: () => resourceTable,

                getStatus: () => ({
                    mode: currentMode,
                    currentPID: currentProcess
                        ? currentProcess.pid
                        : null
                })

            };
                
        })();

        // Make OS Core accessible to other scripts
        window.CineOSCore = CineOSCore;