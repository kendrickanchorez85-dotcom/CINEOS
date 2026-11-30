(() => {
  "use strict";

  const core = window.CineOSCore;
  const SVG_NS = "http://www.w3.org/2000/svg";

  // DOM References
  const $ = (id) => document.getElementById(id);
  const processSelect = $("dl-process");
  const resourceSelect = $("dl-resource");
  const messageEl = $("dl-message");
  const resultEl = $("dl-result");
  const recoverButton = $("dl-recover");

  // Guard if core system is unavailable
  if (!core) {
    messageEl.textContent = "CineOSCore is unavailable. Check the os-core.js path.";
    document.querySelectorAll("button").forEach((btn) => {
      btn.disabled = true;
    });
    return;
  }

  let report = {
    deadlocked: false,
    cycles: [],
    involved: [],
    edges: []
  };

  /* =========================================
     HELPERS & SELECTORS
     ========================================= */
  const getActiveProcesses = () =>
    core.getProcesses().filter((proc) => proc.state !== "TERMINATED");

  const getGraphProcesses = () =>
    getActiveProcesses().filter(
      (proc) => proc.waitingResource || (proc.heldResources || []).length > 0
    );

  const getProcessLabel = (pid) => {
    const proc = core.getProcesses().find((item) => item.pid === pid);
    return proc ? `${proc.name} (PID ${pid})` : `PID ${pid}`;
  };

  function setStatusMessage(text, kind = "") {
    messageEl.textContent = text;
    messageEl.className = kind ? `dl-message ${kind}` : "dl-message";
  }

  function populateSelects() {
    const selectedPid = processSelect.value;
    const selectedRid = resourceSelect.value;

    processSelect.replaceChildren();
    getActiveProcesses().forEach((proc) => {
      const option = document.createElement("option");
      option.value = proc.pid;
      option.textContent = `${proc.name} (PID ${proc.pid}) - ${proc.state}`;
      processSelect.appendChild(option);
    });

    resourceSelect.replaceChildren();
    core.getResources().forEach((res) => {
      const option = document.createElement("option");
      option.value = res.id;
      option.textContent = `${res.id} - ${res.name}`;
      resourceSelect.appendChild(option);
    });

    const hasPrevProcess = [...processSelect.options].some(
      (opt) => opt.value === selectedPid
    );
    if (hasPrevProcess) {
      processSelect.value = selectedPid;
    }

    if (selectedRid) {
      resourceSelect.value = selectedRid;
    }
  }

  /* =========================================
     SVG GRAPH RENDERING
     ========================================= */
  function createSvgElement(tag, attrs = {}, textContent) {
    const element = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([key, value]) => {
      element.setAttribute(key, value);
    });
    if (textContent !== undefined) {
      element.textContent = textContent;
    }
    return element;
  }

  function createArrowDefs() {
    const defs = createSvgElement("defs");
    const markers = [
      { id: "arrow-grey", color: "#64748b" },
      { id: "arrow-red", color: "#dc2626" }
    ];

    markers.forEach(({ id, color }) => {
      const marker = createSvgElement("marker", {
        id,
        viewBox: "0 0 10 10",
        refX: 9,
        refY: 5,
        markerWidth: 7,
        markerHeight: 7,
        orient: "auto-start-reverse"
      });
      marker.appendChild(createSvgElement("path", { d: "M0,0 L10,5 L0,10 z", fill: color }));
      defs.appendChild(marker);
    });

    return defs;
  }

  function drawGraph() {
    const graphBox = $("dl-graph");
    const resources = core.getResources();
    const processes = getGraphProcesses();

    if (!processes.length) {
      graphBox.innerHTML =
        '<p class="dl-empty">No process holds or waits for a resource yet. Use Request or Load Deadlock Demo.</p>';
      return;
    }

    const width = 760;
    const height = 280;
    const processY = 55;
    const resourceY = 225;

    const getSpreadX = (count, index) => (width / (count + 1)) * (index + 1);

    const processPositions = {};
    const resourcePositions = {};

    processes.forEach((proc, i) => {
      processPositions[proc.pid] = { x: getSpreadX(processes.length, i), y: processY };
    });

    resources.forEach((res, i) => {
      resourcePositions[res.id] = { x: getSpreadX(resources.length, i), y: resourceY };
    });

    const cyclePids = new Set(report.involved);
    const cycleResourceIds = new Set();

    processes.forEach((proc) => {
      if (cyclePids.has(proc.pid) && proc.waitingResource) {
        cycleResourceIds.add(proc.waitingResource);
      }
    });

    const svg = createSvgElement("svg", {
      viewBox: `0 0 ${width} ${height}`,
      role: "img",
      "aria-label": "Resource allocation graph"
    });

    svg.appendChild(createArrowDefs());

    function appendEdge(from, to, isRed, isDashed) {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const length = Math.hypot(dx, dy) || 1;

      const startX = from.x + (dx / length) * 26;
      const startY = from.y + (dy / length) * 26;
      const endX = to.x - (dx / length) * 28;
      const endY = to.y - (dy / length) * 28;

      const markerType = isRed ? "red" : "grey";

      svg.appendChild(
        createSvgElement("line", {
          x1: startX,
          y1: startY,
          x2: endX,
          y2: endY,
          stroke: isRed ? "#dc2626" : "#64748b",
          "stroke-width": isRed ? 3 : 2,
          "stroke-dasharray": isDashed ? "7 5" : "0",
          "marker-end": `url(#arrow-${markerType})`
        })
      );
    }

    // Hold edges (Resource -> Process)
    resources.forEach((res) => {
      if (res.holder !== null && processPositions[res.holder]) {
        const isCycleEdge = cyclePids.has(res.holder) && cycleResourceIds.has(res.id);
        appendEdge(resourcePositions[res.id], processPositions[res.holder], isCycleEdge, false);
      }
    });

    // Wait edges (Process -> Resource)
    processes.forEach((proc) => {
      if (proc.waitingResource && resourcePositions[proc.waitingResource]) {
        const isCycleEdge = cyclePids.has(proc.pid);
        appendEdge(
          processPositions[proc.pid],
          resourcePositions[proc.waitingResource],
          isCycleEdge,
          true
        );
      }
    });

    // Process nodes
    processes.forEach((proc) => {
      const pos = processPositions[proc.pid];
      const inCycle = cyclePids.has(proc.pid);

      svg.appendChild(
        createSvgElement("circle", {
          cx: pos.x,
          cy: pos.y,
          r: 26,
          fill: inCycle ? "#fee2e2" : "#dbeafe",
          stroke: inCycle ? "#dc2626" : "#2563eb",
          "stroke-width": 2.5
        })
      );
      svg.appendChild(
        createSvgElement(
          "text",
          {
            x: pos.x,
            y: pos.y + 4,
            "text-anchor": "middle",
            "font-size": 11,
            "font-weight": 700,
            fill: "#172033"
          },
          `P${proc.pid}`
        )
      );
      svg.appendChild(
        createSvgElement(
          "text",
          {
            x: pos.x,
            y: pos.y - 36,
            "text-anchor": "middle",
            "font-size": 11,
            fill: "#475569"
          },
          proc.name
        )
      );
    });

    // Resource nodes
    resources.forEach((res) => {
      const pos = resourcePositions[res.id];
      const inCycle = cycleResourceIds.has(res.id);

      svg.appendChild(
        createSvgElement("rect", {
          x: pos.x - 26,
          y: pos.y - 22,
          width: 52,
          height: 44,
          rx: 6,
          fill: inCycle ? "#fee2e2" : "#f1f5f9",
          stroke: inCycle ? "#dc2626" : "#64748b",
          "stroke-width": 2.5
        })
      );
      svg.appendChild(
        createSvgElement(
          "text",
          {
            x: pos.x,
            y: pos.y + 4,
            "text-anchor": "middle",
            "font-size": 12,
            "font-weight": 700,
            fill: "#172033"
          },
          res.id
        )
      );
      svg.appendChild(
        createSvgElement(
          "text",
          {
            x: pos.x,
            y: pos.y + 40,
            "text-anchor": "middle",
            "font-size": 11,
            fill: "#475569"
          },
          res.name
        )
      );
    });

    graphBox.replaceChildren(svg);
  }

  /* =========================================
     TABLE & SUMMARY RENDERING
     ========================================= */
  function drawTable() {
    const tbody = $("dl-rows");
    tbody.replaceChildren();

    core.getResources().forEach((res) => {
      const row = document.createElement("tr");
      const cells = [
        res.id,
        res.name,
        res.holder === null ? "Free" : getProcessLabel(res.holder),
        res.waitQueue.length ? res.waitQueue.map(getProcessLabel).join(", ") : "—"
      ];

      cells.forEach((value) => {
        const td = document.createElement("td");
        td.textContent = value;
        row.appendChild(td);
      });

      tbody.appendChild(row);
    });
  }

  function drawSummary() {
    const statusEl = $("dl-status");
    statusEl.textContent = report.deadlocked ? "DEADLOCK" : "SAFE";
    statusEl.className = report.deadlocked ? "dl-bad" : "dl-good";

    $("dl-in-use").textContent = core
      .getResources()
      .filter((res) => res.holder !== null).length;

    $("dl-blocked").textContent = getActiveProcesses().filter(
      (proc) => proc.waitingResource
    ).length;

    $("dl-involved").textContent = report.involved.length;
    recoverButton.disabled = !report.deadlocked;
  }

  function renderAll() {
    populateSelects();
    drawSummary();
    drawGraph();
    drawTable();
  }

  /* =========================================
     DEADLOCK DETECTION & ACTIONS
     ========================================= */
  function runDetection(announce = true) {
    report = core.systemCall("DETECT_DEADLOCK");

    if (announce) {
      if (report.deadlocked) {
        const cycleText = report.cycles
          .map((cycle) => cycle.concat(cycle[0]).map(getProcessLabel).join(" → "))
          .join("  |  ");

        resultEl.textContent =
          `Deadlock found: ${cycleText}. ` +
          "Each process in the cycle holds something the next one needs.";
        resultEl.className = "dl-message dl-bad";
      } else {
        resultEl.textContent = "No deadlock. The wait-for graph has no cycles.";
        resultEl.className = "dl-message dl-good";
      }
    }

    renderAll();
  }

  function clearPreviousDemoProcesses() {
    getActiveProcesses()
      .filter((proc) => proc.name.startsWith("Booking Request "))
      .forEach((proc) => core.systemCall("TERMINATE_PROCESS", proc.pid));
  }

  $("dl-request").addEventListener("click", () => {
    const pid = Number(processSelect.value);
    const rid = resourceSelect.value;

    if (!pid || !rid) {
      return setStatusMessage("Pick a process and a resource first.");
    }

    const outcome = core.systemCall("REQUEST_RESOURCE", pid, rid);
    const procLabel = getProcessLabel(pid);

    if (outcome === "GRANTED") {
      setStatusMessage(`${procLabel} now holds ${rid}.`);
    } else if (outcome === "BLOCKED") {
      setStatusMessage(`${procLabel} is blocked waiting for ${rid}.`);
    } else {
      setStatusMessage("Request rejected. A blocked process cannot make another request.");
    }

    runDetection(true);
  });

  $("dl-release").addEventListener("click", () => {
    const pid = Number(processSelect.value);
    const rid = resourceSelect.value;

    if (!pid || !rid) {
      return setStatusMessage("Pick a process and a resource first.");
    }

    const released = core.systemCall("RELEASE_RESOURCE", pid, rid);
    const procLabel = getProcessLabel(pid);

    setStatusMessage(
      released
        ? `${procLabel} released ${rid}.`
        : `Release rejected. That process does not hold ${rid}.`
    );

    runDetection(true);
  });

  $("dl-detect").addEventListener("click", () => {
    setStatusMessage("Detection run.");
    runDetection(true);
  });

  recoverButton.addEventListener("click", () => {
    const victim = core.systemCall("RESOLVE_DEADLOCK");
    setStatusMessage(
      victim
        ? `Recovery: terminated ${getProcessLabel(victim.pid)} (lowest priority in the cycle) and released its resources.`
        : "Nothing to recover. No deadlock was found."
    );
    runDetection(true);
  });

  $("dl-demo").addEventListener("click", () => {
    clearPreviousDemoProcesses();

    const freeResources = core.getResources().filter((res) => res.holder === null);
    if (freeResources.length < 2) {
      return setStatusMessage("The demo needs two free resources. Release some first.");
    }

    const procA = core.systemCall("CREATE_PROCESS", "Booking Request A", {
      priority: 1,
      cpuBurst: 6
    });
    const procB = core.systemCall("CREATE_PROCESS", "Booking Request B", {
      priority: 2,
      cpuBurst: 6
    });

    if (!procA || !procB) {
      return setStatusMessage("Could not create the demo processes.");
    }

    const r1 = freeResources[0].id;
    const r2 = freeResources[1].id;

    core.systemCall("REQUEST_RESOURCE", procA.pid, r1);
    core.systemCall("REQUEST_RESOURCE", procB.pid, r2);
    core.systemCall("REQUEST_RESOURCE", procA.pid, r2);
    core.systemCall("REQUEST_RESOURCE", procB.pid, r1);

    setStatusMessage(
      `Demo loaded: A holds ${r1} and wants ${r2}, while B holds ${r2} and wants ${r1}.`
    );
    runDetection(true);
  });

  window.addEventListener("storage", () => runDetection(false));
  runDetection(false);
})();   