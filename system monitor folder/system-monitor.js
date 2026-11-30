(() => {
  "use strict";

  const core = window.CineOSCore;
  const $ = (id) => document.getElementById(id);
  const canvas = $("sm-chart");
  const ctx = canvas.getContext("2d");
  const history = [];
  const MAX_POINTS = 24;
  const MEMORY_PER_PROCESS_MB = 32;
  const MEMORY_PER_THREAD_MB = 4;
  const MEMORY_CAPACITY_MB = 512;

  if (!core) {
    $("sm-latest-event").textContent = "CineOSCore unavailable";
    $("sm-updated").textContent = "Kernel connection offline";
    return;
  }

  function activeThreads(threads) {
    return threads.filter(thread => {
      const state = String(thread.state || "").toUpperCase();
      return state !== "FINISHED" && state !== "TERMINATED";
    });
  }

  function drawChart() {
    const width = canvas.clientWidth || 600;
    const height = 230;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const left = 34, right = 12, top = 12, bottom = 27;
    const chartWidth = width - left - right;
    const chartHeight = height - top - bottom;

    ctx.font = "10px Arial";
    ctx.fillStyle = "#64748b";
    [0, 50, 100].forEach(value => {
      const y = top + chartHeight - (value / 100) * chartHeight;
      ctx.strokeStyle = "#e8edf3";
      ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(width - right, y); ctx.stroke();
      ctx.fillText(value + "%", 2, y + 3);
    });

    if (!history.length) return;
    const points = history.map((value, index) => ({
      x: left + (history.length === 1 ? chartWidth : index * chartWidth / (MAX_POINTS - 1)),
      y: top + chartHeight - (value / 100) * chartHeight
    }));

    ctx.strokeStyle = "#2563eb";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
    ctx.stroke();

    points.forEach(point => {
      ctx.fillStyle = "#2563eb";
      ctx.beginPath(); ctx.arc(point.x, point.y, 3, 0, Math.PI * 2); ctx.fill();
    });
  }

  function update() {
    const processes = core.getProcesses() || [];
    const threads = core.getThreads() || [];
    const logs = core.getLogs() || [];
    const activeProcesses = processes.filter(p => String(p.state || "").toUpperCase() !== "TERMINATED");
    const runningProcesses = activeProcesses.filter(p => String(p.state || "").toUpperCase() === "RUNNING");
    const threadsInUse = activeThreads(threads);

    // The simulator models one CPU. It is busy when at least one process is RUNNING.
    const cpu = runningProcesses.length > 0 ? 100 : 0;
    const memory = activeProcesses.length * MEMORY_PER_PROCESS_MB +
                   threadsInUse.length * MEMORY_PER_THREAD_MB;
    const memoryPercent = Math.min(100, Math.round(memory / MEMORY_CAPACITY_MB * 100));

    $("sm-cpu").textContent = cpu + "%";
    $("sm-cpu-detail").textContent = runningProcesses.length ? runningProcesses.length + " process(es) in RUNNING state" : "No process currently running";
    $("sm-cpu-bar").style.width = cpu + "%";
    $("sm-memory").textContent = memory + " MB";
    $("sm-memory-detail").textContent = "Estimated of " + MEMORY_CAPACITY_MB + " MB simulator capacity";
    $("sm-memory-bar").style.width = memoryPercent + "%";
    $("sm-processes").textContent = activeProcesses.length;
    $("sm-threads").textContent = threadsInUse.length;

    const systemCalls = logs.filter(entry => String(entry.message || "").startsWith("System Call:")).length;
    $("sm-system-calls").textContent = systemCalls;
    const status = core.getStatus ? core.getStatus() : {};
    $("sm-mode").textContent = status.mode || "USER";
    $("sm-latest-event").textContent = logs.length ? logs[logs.length - 1].message : "No events recorded";

    history.push(cpu);
    if (history.length > MAX_POINTS) history.shift();
    $("sm-updated").textContent = "Updated " + new Date().toLocaleTimeString();
    drawChart();
  }

  update();
  window.setInterval(update, 2000);
  window.addEventListener("resize", drawChart);
  window.addEventListener("storage", update);
})();
