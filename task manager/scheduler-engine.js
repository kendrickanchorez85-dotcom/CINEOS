
(() => {
    "use strict";

    function simulate(inputProcesses, algorithm = "FCFS", quantum = 2) {
        const validAlgorithms = ["FCFS", "SJF", "RR", "PRIORITY"];

        if (!validAlgorithms.includes(algorithm)) {
            throw new Error("Invalid scheduling algorithm.");
        }

        if (!Array.isArray(inputProcesses) || inputProcesses.length === 0) {
            throw new Error("No processes available.");
        }

        quantum = Math.max(1, Number(quantum) || 1);

        const usedPIDs = new Set();

        const processes = inputProcesses.map((p, index) => {
            const pid = p.pid ?? index + 1;
            const arrival = Number(p.arrival);
            const burst = Number(p.burst);
            const priority = Number(p.priority ?? 1);

            if (usedPIDs.has(pid)) {
                throw new Error("Duplicate PID: " + pid);
            }

            if (
                !Number.isFinite(arrival) || arrival < 0 ||
                !Number.isFinite(burst) || burst <= 0 ||
                !Number.isFinite(priority)
            ) {
                throw new Error("Invalid process data for PID " + pid);
            }

            usedPIDs.add(pid);

            return {
                pid,
                name: p.name || `Process ${index + 1}`,
                arrival,
                burst,
                priority,
                remaining: burst,
                firstStart: null,
                completion: null
            };
        });

        const gantt = [];
        const decisions = [];
        const snapshots = [];
        const readyQueue = [];

        let time = 0;
        let completedCount = 0;
        let running = null;
        let previousPID = null;
        let contextSwitches = 0;

        function addArrivals() {
            const arrived = processes
                .filter(p =>
                    p.arrival <= time &&
                    p.remaining > 0 &&
                    p !== running &&
                    !readyQueue.includes(p)
                )
                .sort((a, b) =>
                    a.arrival - b.arrival || a.pid - b.pid
                );

            readyQueue.push(...arrived);
        }

        function saveSnapshot(event, executedPID = null) {
            snapshots.push({
                time,
                event,
                runningPID: running ? running.pid : null,
                executedPID,
                readyQueue: readyQueue.map(p => p.pid),
                processes: processes.map(p => ({
                    pid: p.pid,
                    name: p.name,
                    remaining: p.remaining,
                    state: p.remaining <= 0
                        ? "TERMINATED"
                        : p === running
                            ? "RUNNING"
                            : readyQueue.includes(p)
                                ? "READY"
                                : "NEW"
                }))
            });
        }

        function addGanttSegment(process, start, end) {
            const last = gantt[gantt.length - 1];

            if (
                last &&
                last.pid === process.pid &&
                last.end === start
            ) {
                last.end = end;
                last.duration += end - start;
            } else {
                gantt.push({
                    pid: process.pid,
                    name: process.name,
                    start,
                    end,
                    duration: end - start,
                    idle: false
                });
            }
        }

        function addIdleSegment(start, end) {
            const last = gantt[gantt.length - 1];

            if (last && last.idle && last.end === start) {
                last.end = end;
                last.duration += end - start;
            } else {
                gantt.push({
                    pid: null,
                    name: "CPU Idle",
                    start,
                    end,
                    duration: end - start,
                    idle: true
                });
            }
        }

        function selectProcess() {
            if (algorithm === "FCFS") {
                readyQueue.sort((a, b) =>
                    a.arrival - b.arrival || a.pid - b.pid
                );
            } else if (algorithm === "SJF") {
                readyQueue.sort((a, b) =>
                    a.burst - b.burst ||
                    a.arrival - b.arrival ||
                    a.pid - b.pid
                );
            } else if (algorithm === "PRIORITY") {
                readyQueue.sort((a, b) =>
                    a.priority - b.priority ||
                    a.arrival - b.arrival ||
                    a.pid - b.pid
                );
            }

            return readyQueue.shift();
        }

        // Explain why a process was selected.
        function getReason(process, availableProcesses) {
            const candidates = [...availableProcesses];

            if (algorithm === "FCFS") {
                candidates.sort((a, b) =>
                    a.arrival - b.arrival || a.pid - b.pid
                );

                const comparisons = candidates.map(p =>
                    p.name + " (PID " + p.pid +
                    "): Arrival " + p.arrival
                ).join(", ");

                return process.name +
                    " (PID " + process.pid +
                    ") was selected because it arrived first among the available processes. " +
                    "Comparison: " + comparisons + ".";
            }

            if (algorithm === "SJF") {
                candidates.sort((a, b) =>
                    a.burst - b.burst ||
                    a.arrival - b.arrival ||
                    a.pid - b.pid
                );

                const comparisons = candidates.map(p =>
                    p.name + " (PID " + p.pid +
                    "): " + p.burst + " CPU units"
                ).join(", ");

                return process.name +
                    " (PID " + process.pid +
                    ") was selected because it has the shortest CPU burst (" +
                    process.burst +
                    " units) among the available processes. " +
                    "Comparison: " + comparisons + ".";
            }

            if (algorithm === "PRIORITY") {
                candidates.sort((a, b) =>
                    a.priority - b.priority ||
                    a.arrival - b.arrival ||
                    a.pid - b.pid
                );

                const comparisons = candidates.map(p =>
                    p.name + " (PID " + p.pid +
                    "): Priority " + p.priority
                ).join(", ");

                return process.name +
                    " (PID " + process.pid +
                    ") was selected because it has the highest priority. " +
                    "Its priority number is " + process.priority +
                    ", where a lower number means higher priority. " +
                    "Comparison: " + comparisons + ".";
            }

            if (algorithm === "RR") {
                const queueOrder = candidates.map((p, index) =>
                    (index + 1) + ". " + p.name +
                    " (PID " + p.pid + ")"
                ).join(" → ");

                return process.name +
                    " (PID " + process.pid +
                    ") was selected because it was first in the Round Robin Ready Queue. " +
                    "Queue order before selection: " + queueOrder +
                    ". It can use up to " + quantum +
                    " CPU units before giving other processes a turn.";
            }

            return "Scheduling decision completed.";
        }

        function runUnit(process) {
            const start = time;

            if (process.firstStart === null) {
                process.firstStart = time;
            }

            process.remaining--;
            time++;

            addGanttSegment(process, start, time);

            if (process.remaining <= 0) {
                process.remaining = 0;
                process.completion = time;
                completedCount++;
                running = null;
            }

            addArrivals();

            saveSnapshot(
                process.remaining === 0
                    ? "Process completed"
                    : "CPU executing",
                process.pid
            );
        }

        // Initial state
        addArrivals();
        saveSnapshot("Simulation started");

        // Main simulation loop
        while (completedCount < processes.length) {
            addArrivals();

            if (readyQueue.length === 0) {
                const next = processes
                    .filter(p => p.remaining > 0)
                    .sort((a, b) =>
                        a.arrival - b.arrival || a.pid - b.pid
                    )[0];

                if (!next) break;

                if (next.arrival > time) {
                    const idleStart = time;

                    while (time < next.arrival) {
                        time++;
                        addArrivals();
                        addIdleSegment(time - 1, time);
                        saveSnapshot("CPU Idle");
                    }
                }
            }

            // Save the Ready Queue before selecting a process.
            const availableProcesses = [...readyQueue];

            running = selectProcess();

            if (!running) continue;

            if (previousPID !== null && previousPID !== running.pid) {
                contextSwitches++;
            }

            decisions.push({
                time,
                pid: running.pid,
                name: running.name,
                algorithm,
                reason: getReason(running, availableProcesses)
            });

            previousPID = running.pid;
            saveSnapshot("Process dispatched");

            // Round Robin: run for at most one quantum
            if (algorithm === "RR") {
                let units = Math.min(quantum, running.remaining);

                while (units > 0 && running !== null) {
                    const selected = running;
                    runUnit(selected);
                    units--;
                }

                const lastProcess = processes.find(
                    p => p.pid === previousPID
                );

                if (lastProcess && lastProcess.remaining > 0) {
                    readyQueue.push(lastProcess);
                    saveSnapshot("Time quantum completed");
                }
            }

            // Non-preemptive algorithms
            else {
                const selected = running;

                while (running === selected) {
                    runUnit(selected);
                }
            }
        }

        const results = processes.map(p => {
            const turnaround = p.completion - p.arrival;
            const waiting = turnaround - p.burst;
            const response = p.firstStart - p.arrival;

            return {
                pid: p.pid,
                name: p.name,
                arrival: p.arrival,
                burst: p.burst,
                priority: p.priority,
                completion: p.completion,
                turnaround,
                waiting,
                response
            };
        });

        const average = key =>
            results.reduce((sum, p) => sum + p[key], 0) / results.length;

        return {
            algorithm,
            quantum: algorithm === "RR" ? quantum : null,
            gantt,
            decisions,
            snapshots,
            processes: results,
            contextSwitches,
            averages: {
                waiting: average("waiting"),
                turnaround: average("turnaround"),
                response: average("response")
            },
            totalTime: time
        };
    }

    window.CineOSScheduler = { simulate };
})();
