(() => {
  "use strict";

  const core = window.CineOSCore;
  const $ = (id) => document.getElementById(id);

  const rows = $("tm-process-rows");
  const message = $("tm-message");
  const refreshButton = $("tm-refresh");

  if (!core) {
    rows.innerHTML = '<tr><td colspan="7" class="tm-empty">CineOSCore is unavailable. Check that os-core.js loads before task-manager.js.</td></tr>';
    message.textContent = "Kernel connection: OFFLINE";
    refreshButton.disabled = true;
    return;
  }

  const read = (value, fallback = "—") =>
    value === undefined || value === null || value === "" ? fallback : value;

  function getActiveProcesses(processes) {
    return processes.filter(p => String(p.state || "").toUpperCase() !== "TERMINATED");
  }

  function render() {
    const processes = core.getProcesses() || [];
    const threads = core.getThreads() || [];
    const active = getActiveProcesses(processes);

    $("tm-active-count").textContent = active.length;
    $("tm-running-count").textContent = active.filter(p => String(p.state).toUpperCase() === "RUNNING").length;
    $("tm-waiting-count").textContent = active.filter(p => String(p.state).toUpperCase() === "WAITING").length;
    $("tm-thread-count").textContent = threads.filter(t => {
      const state = String(t.state || "").toUpperCase();
      return state !== "TERMINATED" && state !== "FINISHED";
    }).length;

    if (!processes.length) {
      rows.innerHTML = '<tr><td colspan="7" class="tm-empty">No processes have been created yet.</td></tr>';
      message.textContent = "Connected to CineOSCore. No process records found.";
      return;
    }

    rows.replaceChildren();
    processes.slice().reverse().forEach(process => {
      const tr = document.createElement("tr");
      const pid = read(process.pid);
      const state = String(read(process.state, "UNKNOWN")).toUpperCase();
      const threadCount = Array.isArray(process.threadIDs)
        ? process.threadIDs.length
        : threads.filter(t => t.pid === process.pid || t.processPID === process.pid).length;

      const values = [
        pid,
        read(process.name),
        state,
        read(process.priority),
        read(process.cpuBurst),
        threadCount
      ];

      values.forEach((value, index) => {
        const td = document.createElement("td");
        if (index === 2) {
          const badge = document.createElement("span");
          badge.className = "tm-state " + state.toLowerCase();
          badge.textContent = value;
          td.appendChild(badge);
        } else {
          td.textContent = String(value);
        }
        tr.appendChild(td);
      });

      const actionCell = document.createElement("td");
      const terminate = document.createElement("button");
      terminate.className = "tm-terminate";
      terminate.type = "button";
      terminate.textContent = "Terminate";
      terminate.disabled = state === "TERMINATED";
      terminate.addEventListener("click", () => terminateProcess(process.pid));
      actionCell.appendChild(terminate);
      tr.appendChild(actionCell);
      rows.appendChild(tr);
    });

    message.textContent = "Connected to CineOSCore • " + processes.length + " process record(s)";
  }

  function terminateProcess(pid) {
    if (pid === undefined || pid === null) return;
    const confirmed = window.confirm("Terminate process PID " + pid + " in the CineOS simulator?");
    if (!confirmed) return;

    try {
      const result = core.systemCall("TERMINATE_PROCESS", pid);
      if (result === false) {
        message.textContent = "The kernel rejected the terminate request for PID " + pid + ".";
      } else {
        message.textContent = "Terminate request sent for PID " + pid + ".";
      }
    } catch (error) {
      message.textContent = "Could not terminate PID " + pid + ": " + error.message;
    }
    render();
  }

  refreshButton.addEventListener("click", render);
  render();
  window.addEventListener("storage", render);
})();
