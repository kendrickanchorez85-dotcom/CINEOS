
(() => {
    "use strict";

    const $ = id => document.getElementById(id);

    const sampleProcesses = [
        { pid: 1, name: "Browser", arrival: 0, burst: 5, priority: 2 },
        { pid: 2, name: "File Manager", arrival: 1, burst: 3, priority: 1 },
        { pid: 3, name: "System Monitor", arrival: 2, burst: 1, priority: 3 },
        { pid: 4, name: "Task Manager", arrival: 3, burst: 4, priority: 2 }
    ];

    const algorithmSelect = $("scheduler-algorithm");
    const quantumInput = $("scheduler-quantum");
    const quantumField = $("quantum-field");

    const startButton = $("scheduler-start");
    const pauseButton = $("scheduler-pause");
    const stepButton = $("scheduler-step");
    const resetButton = $("scheduler-reset");

    const ganttContainer = $("scheduler-gantt");
    const readyQueue = $("scheduler-ready-queue");
    const status = $("scheduler-status");

    const runningDisplay = $("scheduler-running");
    const remainingDisplay = $("scheduler-remaining");
    const timeDisplay = $("scheduler-time");
    const switchesDisplay = $("scheduler-context-switches");

    const liveGrid = document.querySelector(".scheduler-live-grid");
    const resultsPanel = document.querySelector(".scheduler-results");
    const schedulerHeading = document.querySelector(
        ".scheduler-panel .tm-panel-heading"
    );

    let result = null;
    let currentStep = 0;
    let timer = null;
    let contextSwitches = 0;
    let viewMode = "OS";

    // WHY? EXPLAINER STATE
    let selectedDecisionIndex = 0;

    function createElement(tag, className, content) {
        const element = document.createElement(tag);

        if (className) element.className = className;
        if (content !== undefined) element.textContent = content;

        return element;
    }

    // ==========================================
    // DUAL VIEW
    // ==========================================

    const viewButton = createElement(
        "button",
        "tm-button",
        "Switch to Story View"
    );

    viewButton.type = "button";
    viewButton.id = "dual-view-toggle";

    schedulerHeading.appendChild(viewButton);

    // Create Story View dashboard
    const storyPanel = createElement(
        "section",
        "story-view-dashboard"
    );

    storyPanel.id = "story-view-dashboard";
    storyPanel.style.display = "none";

    const storyTitle = createElement(
        "h3",
        "",
        "Cinema Ticketing Operations"
    );

    const storyDescription = createElement(
        "p",
        "",
        "Follow the customer requests as the cinema serves them."
    );

    storyPanel.append(storyTitle, storyDescription);

    const storyLiveGrid = createElement(
        "div",
        "story-live-grid"
    );

    function createStoryCard(label, id) {
        const card = createElement("article", "tm-card");

        card.appendChild(createElement("span", "", label));

        const value = createElement("strong", "", "—");
        value.id = id;

        card.appendChild(value);
        storyLiveGrid.appendChild(card);

        return value;
    }

    const storyRunning = createStoryCard(
        "Customer Being Served",
        "story-running"
    );

    const storyRemaining = createStoryCard(
        "Remaining Service Time",
        "story-remaining"
    );

    const storyTime = createStoryCard(
        "Cinema Time",
        "story-time"
    );

    const storySwitches = createStoryCard(
        "Customer Switching",
        "story-switches"
    );

    storyPanel.appendChild(storyLiveGrid);

    const waitingTitle = createElement(
        "h3",
        "",
        "Customers Waiting in Line"
    );

    const storyQueue = createElement(
        "div",
        "story-queue"
    );

    storyPanel.append(waitingTitle, storyQueue);

    const timelineTitle = createElement(
        "h3",
        "",
        "Cinema Service Timeline"
    );

    const storyTimeline = createElement(
        "div",
        "story-timeline"
    );

    storyPanel.append(timelineTitle, storyTimeline);

    const storyMetricsTitle = createElement(
        "h3",
        "",
        "Service Performance"
    );

    const storyMetrics = createElement(
        "div",
        "story-metrics"
    );

    storyPanel.append(storyMetricsTitle, storyMetrics);

    const storyNote = createElement(
        "p",
        "story-note",
        "Each customer represents one simulated process. " +
        "The cinema counter represents the CPU."
    );

    storyPanel.appendChild(storyNote);

    liveGrid.parentNode.insertBefore(storyPanel, liveGrid);


    // ==========================================
    // TIME MACHINE
    // ==========================================

    const timeMachinePanel = createElement(
        "section",
        "time-machine-panel"
    );

    timeMachinePanel.id = "time-machine-panel";

    const timeMachineTitle = createElement(
        "h3",
        "",
        "Time Machine"
    );

    const timeMachineDescription = createElement(
        "p",
        "",
        "Rewind, inspect, and replay previous simulation states."
    );

    const timeMachineInfo = createElement(
        "div",
        "time-machine-info",
        "Run the simulation to create historical snapshots."
    );

    const timeMachineSlider = createElement(
        "input",
        "time-machine-slider"
    );

    timeMachineSlider.type = "range";
    timeMachineSlider.min = "0";
    timeMachineSlider.max = "0";
    timeMachineSlider.value = "0";
    timeMachineSlider.step = "1";
    timeMachineSlider.disabled = true;
    timeMachineSlider.id = "time-machine-slider";

    const timeMachineButtons = createElement(
        "div",
        "time-machine-buttons"
    );

    const rewindButton = createElement(
        "button",
        "tm-button",
        "Step Back"
    );

    rewindButton.type = "button";
    rewindButton.id = "time-machine-back";

    const nextSnapshotButton = createElement(
        "button",
        "tm-button",
        "Next"
    );

    nextSnapshotButton.type = "button";
    nextSnapshotButton.id = "time-machine-next";

    const replayButton = createElement(
        "button",
        "tm-button",
        "Replay"
    );

    replayButton.type = "button";
    replayButton.id = "time-machine-replay";

    timeMachineButtons.append(
        rewindButton,
        nextSnapshotButton,
        replayButton
    );

    timeMachinePanel.append(
        timeMachineTitle,
        timeMachineDescription,
        timeMachineInfo,
        timeMachineSlider,
        timeMachineButtons
    );

    liveGrid.parentNode.insertBefore(
        timeMachinePanel,
        liveGrid
    );


    // ==========================================
    // WHY? SCHEDULING EXPLAINER
    // ==========================================

    const whyPanel = createElement(
        "section",
        "why-explainer-panel"
    );

    whyPanel.id = "why-explainer-panel";

    const whyTitle = createElement(
        "h3",
        "",
        "Why? Scheduling Explainer"
    );

    const whyDescription = createElement(
        "p",
        "",
        "Click a scheduling decision to understand why that process was selected."
    );

    const whyContent = createElement(
        "div",
        "why-explainer-content"
    );

    const whyDecisionList = createElement(
        "div",
        "why-decision-list"
    );

    const whyExplanation = createElement(
        "div",
        "why-explanation",
        "Run the simulation to view its scheduling decisions."
    );

    whyContent.append(whyDecisionList, whyExplanation);
    whyPanel.append(whyTitle, whyDescription, whyContent);

    liveGrid.parentNode.insertBefore(
        whyPanel,
        liveGrid
    );


    // ==========================================
    // GENERAL FUNCTIONS
    // ==========================================

    function getCustomerName(pid) {
        return "Customer " + pid;
    }

    function stopTimer() {
        if (timer !== null) {
            clearInterval(timer);
            timer = null;
        }

        startButton.disabled = false;
        pauseButton.disabled = true;
    }

    function updateQuantumVisibility() {
        quantumField.style.display =
            algorithmSelect.value === "RR" ? "block" : "none";
    }

    function getSnapshot() {
        if (!result || !result.snapshots.length) return null;

        return result.snapshots[
            Math.min(currentStep, result.snapshots.length - 1)
        ];
    }


    // ==========================================
    // CONTEXT SWITCH RESTORATION
    // ==========================================

    function calculateContextSwitches() {
        if (!result) return 0;

        let switches = 0;
        let previousPID = null;

        // Only count dispatch events reached by the current snapshot.
        for (let i = 0; i <= currentStep; i++) {
            const snapshot = result.snapshots[i];

            if (snapshot.event !== "Process dispatched") {
                continue;
            }

            const currentPID = snapshot.runningPID;

            if (
                previousPID !== null &&
                currentPID !== previousPID
            ) {
                switches++;
            }

            previousPID = currentPID;
        }

        return switches;
    }


    // ==========================================
    // PREPARE SIMULATION
    // ==========================================

    function prepareSimulation() {
        stopTimer();

        if (!window.CineOSScheduler) {
            status.textContent = "Scheduler engine unavailable.";
            return;
        }

        try {
            result = window.CineOSScheduler.simulate(
                sampleProcesses,
                algorithmSelect.value,
                Number(quantumInput.value)
            );

            currentStep = 0;
            contextSwitches = 0;

            selectedDecisionIndex = 0;

            render();

            status.textContent =
                algorithmSelect.value + " simulation ready.";

        } catch (error) {
            result = null;

            status.textContent =
                "Scheduler error: " + error.message;
        }
    }


    // ==========================================
    // OS VIEW
    // ==========================================

    function renderLiveStatus() {
        const snapshot = getSnapshot();

        if (!snapshot) return;

        const running = snapshot.runningPID !== null
            ? snapshot.processes.find(
                p => p.pid === snapshot.runningPID
            )
            : null;

        runningDisplay.textContent =
            running
                ? running.name + " (P" + running.pid + ")"
                : "CPU Idle";

        remainingDisplay.textContent =
            running ? running.remaining + " units" : "—";

        timeDisplay.textContent = snapshot.time;
        switchesDisplay.textContent = contextSwitches;

        readyQueue.replaceChildren();

        if (snapshot.readyQueue.length === 0) {
            readyQueue.appendChild(
                createElement("p", "", "Ready Queue is empty.")
            );
        } else {
            const queue = createElement(
                "div",
                "ready-queue-list"
            );

            snapshot.readyQueue.forEach(pid => {
                const process = snapshot.processes.find(
                    p => p.pid === pid
                );

                if (process) {
                    queue.appendChild(
                        createElement(
                            "span",
                            "ready-process",
                            process.name + " (P" + process.pid + ")"
                        )
                    );
                }
            });

            readyQueue.appendChild(queue);
        }
    }


    // ==========================================
    // GANTT CHART
    // ==========================================

    function renderGantt() {
        ganttContainer.replaceChildren();

        const snapshot = getSnapshot();

        if (!result || !snapshot || snapshot.time === 0) {
            ganttContainer.appendChild(
                createElement(
                    "p",
                    "",
                    "Waiting for CPU execution..."
                )
            );
            return;
        }

        const timeline = createElement(
            "div",
            "gantt-timeline"
        );

        result.gantt.forEach(segment => {
            if (segment.start >= snapshot.time) return;

            const visibleEnd = Math.min(
                segment.end,
                snapshot.time
            );

            const visibleDuration =
                visibleEnd - segment.start;

            if (visibleDuration <= 0) return;

            const isRunning =
                !segment.idle &&
                segment.end > snapshot.time &&
                segment.pid === snapshot.runningPID;

            const block = createElement(
                "div",
                segment.idle
                    ? "gantt-block gantt-idle"
                    : isRunning
                        ? "gantt-block gantt-running"
                        : "gantt-block"
            );

            if (!segment.idle) {
                block.dataset.pid = segment.pid;
            }

            block.style.flex = String(visibleDuration);

            block.appendChild(
                createElement("strong", "", segment.name)
            );

            block.appendChild(
                createElement(
                    "small",
                    "gantt-time",
                    segment.start + " – " + visibleEnd
                )
            );

            if (isRunning) {
                block.appendChild(
                    createElement(
                        "small",
                        "gantt-active",
                        "RUNNING"
                    )
                );
            }

            timeline.appendChild(block);
        });

        ganttContainer.appendChild(timeline);

        ganttContainer.appendChild(
            createElement(
                "p",
                "gantt-current-time",
                "Current Time: " + snapshot.time
            )
        );
    }


    // ==========================================
    // STORY VIEW
    // ==========================================

    function renderStoryView() {
        const snapshot = getSnapshot();

        if (!snapshot) return;

        const running = snapshot.runningPID !== null
            ? snapshot.processes.find(
                p => p.pid === snapshot.runningPID
            )
            : null;

        storyRunning.textContent = running
            ? getCustomerName(running.pid) + " is being served"
            : "No customer being served";

        storyRemaining.textContent = running
            ? running.remaining + " service units"
            : "—";

        storyTime.textContent = snapshot.time;
        storySwitches.textContent = contextSwitches;

        storyQueue.replaceChildren();

        if (snapshot.readyQueue.length === 0) {
            storyQueue.appendChild(
                createElement(
                    "p",
                    "",
                    "No customers waiting in line."
                )
            );
        } else {
            snapshot.readyQueue.forEach(pid => {
                storyQueue.appendChild(
                    createElement(
                        "span",
                        "story-customer",
                        getCustomerName(pid)
                    )
                );
            });
        }

        storyTimeline.replaceChildren();

        if (snapshot.time === 0) {
            storyTimeline.appendChild(
                createElement(
                    "p",
                    "",
                    "The cinema is ready to serve customers."
                )
            );
        } else {
            result.gantt.forEach(segment => {
                if (segment.start >= snapshot.time) return;

                const visibleEnd = Math.min(
                    segment.end,
                    snapshot.time
                );

                const duration = visibleEnd - segment.start;

                if (duration <= 0) return;

                const block = createElement(
                    "div",
                    segment.idle
                        ? "story-timeline-block story-idle"
                        : "story-timeline-block",
                    segment.idle
                        ? "Counter Idle"
                        : getCustomerName(segment.pid)
                );

                block.style.flex = String(duration);

                block.appendChild(
                    createElement(
                        "small",
                        "",
                        segment.start + " – " + visibleEnd
                    )
                );

                storyTimeline.appendChild(block);
            });
        }

        storyMetrics.replaceChildren();

        const completed =
            currentStep >= result.snapshots.length - 1;

        if (!completed) {
            storyMetrics.appendChild(
                createElement(
                    "p",
                    "",
                    "Performance results will appear after the simulation."
                )
            );
        } else {
            const values = [
                ["Average Waiting", result.averages.waiting],
                ["Average Turnaround", result.averages.turnaround],
                ["Average Response", result.averages.response]
            ];

            values.forEach(([label, value]) => {
                const item = createElement(
                    "div",
                    "tm-card"
                );

                item.appendChild(
                    createElement("span", "", label)
                );

                item.appendChild(
                    createElement(
                        "strong",
                        "",
                        value.toFixed(2) + " units"
                    )
                );

                storyMetrics.appendChild(item);
            });
        }
    }


    // ==========================================
    // TIME MACHINE RENDERING
    // ==========================================

    function renderTimeMachine() {
        if (!result || !result.snapshots.length) {
            timeMachineSlider.disabled = true;
            timeMachineSlider.max = "0";
            timeMachineSlider.value = "0";

            timeMachineInfo.textContent =
                "Run the simulation to create historical snapshots.";

            rewindButton.disabled = true;
            nextSnapshotButton.disabled = true;
            replayButton.disabled = true;

            return;
        }

        const totalSnapshots = result.snapshots.length;
        const snapshot = getSnapshot();

        timeMachineSlider.disabled = false;
        timeMachineSlider.min = "0";
        timeMachineSlider.max = String(totalSnapshots - 1);
        timeMachineSlider.value = String(currentStep);

        timeMachineInfo.textContent =
            "Snapshot " + (currentStep + 1) +
            " of " + totalSnapshots +
            " | Time Unit: " + snapshot.time +
            " | Event: " + snapshot.event;

        rewindButton.disabled = currentStep <= 0;

        nextSnapshotButton.disabled =
            currentStep >= totalSnapshots - 1;

        replayButton.disabled =
            currentStep >= totalSnapshots - 1 ||
            timer !== null;
    }


    // ==========================================
    // WHY? EXPLAINER
    // ==========================================

    function renderDecisions() {
        whyDecisionList.replaceChildren();

        if (
            !result ||
            !result.decisions ||
            result.decisions.length === 0
        ) {
            whyExplanation.textContent =
                "No scheduling decisions are available.";
            return;
        }

        selectedDecisionIndex = Math.min(
            selectedDecisionIndex,
            result.decisions.length - 1
        );

        result.decisions.forEach((decision, index) => {
            const decisionButton = createElement(
                "button",
                "why-decision-button",
                "Time " + decision.time + " — " +
                decision.name + " (PID " + decision.pid + ")"
            );

            decisionButton.type = "button";

            if (index === selectedDecisionIndex) {
                decisionButton.classList.add(
                    "why-decision-active"
                );
            }

            decisionButton.addEventListener("click", () => {
                selectedDecisionIndex = index;
                renderDecisions();
            });

            whyDecisionList.appendChild(decisionButton);
        });

        const selectedDecision =
            result.decisions[selectedDecisionIndex];

        whyExplanation.replaceChildren();

        whyExplanation.appendChild(
            createElement(
                "h4",
                "",
                "Why was " + selectedDecision.name + " selected?"
            )
        );

        whyExplanation.appendChild(
            createElement(
                "p",
                "",
                selectedDecision.reason
            )
        );

        whyExplanation.appendChild(
            createElement(
                "small",
                "",
                "Algorithm: " + selectedDecision.algorithm +
                " • Decision Time: " + selectedDecision.time +
                " • PID: " + selectedDecision.pid
            )
        );
    }

    // ==========================================
    // TASK MANAGER TAB NAVIGATION
    // ==========================================

    const tabButtons = document.querySelectorAll(".tm-tab");

    const processPanel = document
        .getElementById("tm-process-rows")
        ?.closest(".tm-panel");

    const summaryCards = document.querySelector(".tm-summary");
    const schedulerPanel = document.querySelector(".scheduler-panel");

    const dualViewButton = document.getElementById("dual-view-toggle");

    const cpuSchedulerElements = [
        document.querySelector(".scenario-skin"),
        document.querySelector(".scheduler-controls"),
        document.querySelector(".scheduler-buttons"),
        document.getElementById("scheduler-status"),
        liveGrid,
        resultsPanel,
        storyPanel
    ].filter(Boolean);

    function showTab(tabName) {

        // Update active tab button
        tabButtons.forEach((button) => {
            button.classList.toggle(
                "active",
                button.dataset.tab === tabName
            );
        });

        // Hide all main sections first
        if (processPanel) processPanel.hidden = true;
        if (summaryCards) summaryCards.hidden = true;
        if (schedulerPanel) schedulerPanel.hidden = true;

        // Hide scheduler features first
        cpuSchedulerElements.forEach((element) => {
            element.hidden = true;
        });

        timeMachinePanel.hidden = true;
        whyPanel.hidden = true;

        if (dualViewButton) {
            dualViewButton.hidden = true;
        }

        // Show selected tab
        if (tabName === "processes") {

            if (processPanel) processPanel.hidden = false;
            if (summaryCards) summaryCards.hidden = false;

        } else {

            if (schedulerPanel) schedulerPanel.hidden = false;

            if (tabName === "scheduler") {

                cpuSchedulerElements.forEach((element) => {
                    element.hidden = false;
                });

                if (dualViewButton) {
                    dualViewButton.hidden = false;
                }

            } else if (tabName === "time-machine") {

                timeMachinePanel.hidden = false;

            } else if (tabName === "why-explainer") {

                whyPanel.hidden = false;

            }
        }
    }

    // Tab button events
    tabButtons.forEach((button) => {
        button.addEventListener("click", () => {
            showTab(button.dataset.tab);
        });
    });

    // Default tab
    showTab("processes");



    // ==========================================
    // SCHEDULING METRICS
    // ==========================================

    function renderMetrics() {
        const completed =
            result &&
            currentStep >= result.snapshots.length - 1;

        if (!completed) {
            $("scheduler-waiting").textContent = "—";
            $("scheduler-turnaround").textContent = "—";
            $("scheduler-response").textContent = "—";
            return;
        }

        $("scheduler-waiting").textContent =
            result.averages.waiting.toFixed(2);

        $("scheduler-turnaround").textContent =
            result.averages.turnaround.toFixed(2);

        $("scheduler-response").textContent =
            result.averages.response.toFixed(2);
    }


    // ==========================================
    // MAIN RENDER FUNCTION
    // ==========================================

    function render() {
        // Restore the context-switch count for this snapshot.
        contextSwitches = calculateContextSwitches();

        renderLiveStatus();
        renderGantt();
        renderMetrics();
        renderStoryView();
        renderTimeMachine();
        renderDecisions();
    }


    // ==========================================
    // DUAL VIEW TOGGLE
    // ==========================================

    function switchView() {
        viewMode = viewMode === "OS" ? "STORY" : "OS";

        const storyMode = viewMode === "STORY";

        liveGrid.style.display = storyMode ? "none" : "grid";
        resultsPanel.style.display = storyMode ? "none" : "block";
        storyPanel.style.display = storyMode ? "block" : "none";

        viewButton.textContent = storyMode
            ? "Switch to OS View"
            : "Switch to Story View";
    }


    // ==========================================
    // SIMULATION CONTROLS
    // ==========================================

    function advanceStep() {
        if (!result || currentStep >= result.snapshots.length - 1) {
            stopTimer();
            renderTimeMachine();
            return;
        }

        currentStep++;

        render();

        const current = getSnapshot();

        if (currentStep >= result.snapshots.length - 1) {
            stopTimer();
            renderTimeMachine();

            status.textContent =
                "Simulation completed. Total CPU time: " +
                result.totalTime + " units.";
        } else {
            status.textContent =
                current.event + " • Time: " + current.time;
        }
    }

    function startSimulation() {
        if (!result) prepareSimulation();

        if (!result || currentStep >= result.snapshots.length - 1) {
            return;
        }

        stopTimer();

        startButton.disabled = true;
        pauseButton.disabled = false;

        renderTimeMachine();

        status.textContent = "Simulation running...";

        timer = setInterval(advanceStep, 800);

        renderTimeMachine();
    }

    function pauseSimulation() {
        stopTimer();

        renderTimeMachine();

        status.textContent = "Simulation paused.";
    }

    function resetSimulation() {
        prepareSimulation();

        status.textContent = "Simulation reset. Ready to start.";
    }


    // ==========================================
    // TIME MACHINE CONTROLS
    // ==========================================

    function rewindOneSnapshot() {
        stopTimer();

        if (!result || currentStep <= 0) return;

        currentStep--;

        render();

        const snapshot = getSnapshot();

        status.textContent =
            "Rewound to Time " + snapshot.time +
            " • " + snapshot.event;
    }

    function moveToNextSnapshot() {
        stopTimer();

        if (!result || currentStep >= result.snapshots.length - 1) {
            return;
        }

        currentStep++;

        render();

        const snapshot = getSnapshot();

        status.textContent =
            "Moved to Time " + snapshot.time +
            " • " + snapshot.event;
    }

    function jumpToSnapshot() {
        stopTimer();

        if (!result) return;

        currentStep = Number(timeMachineSlider.value);

        render();

        const snapshot = getSnapshot();

        status.textContent =
            "Time Machine: Time " + snapshot.time +
            " • " + snapshot.event;
    }


    // ==========================================
    // EVENT LISTENERS
    // ==========================================

    viewButton.addEventListener("click", switchView);

    startButton.addEventListener("click", startSimulation);
    pauseButton.addEventListener("click", pauseSimulation);

    stepButton.addEventListener("click", () => {
        stopTimer();
        advanceStep();
    });

    resetButton.addEventListener("click", resetSimulation);

    algorithmSelect.addEventListener("change", () => {
        updateQuantumVisibility();
        prepareSimulation();
    });

    quantumInput.addEventListener("change", prepareSimulation);

    // Time Machine events
    timeMachineSlider.addEventListener(
        "input",
        jumpToSnapshot
    );

    rewindButton.addEventListener(
        "click",
        rewindOneSnapshot
    );

    nextSnapshotButton.addEventListener(
        "click",
        moveToNextSnapshot
    );

    replayButton.addEventListener(
        "click",
        startSimulation
    );


    // ==========================================
    // INITIALIZE
    // ==========================================

    updateQuantumVisibility();
    prepareSimulation();

})();
