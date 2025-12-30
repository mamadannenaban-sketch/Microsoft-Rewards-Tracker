(function () {
  "use strict";

  const DB_NAME = "rewards_pwa_v1";
  const GOAL_NAME = "rewards_goal_v1";

  const state = {
    entries: JSON.parse(localStorage.getItem(DB_NAME) || "[]"),
    target: parseInt(localStorage.getItem(GOAL_NAME) || "10000"),
  };

  const els = {
    form: document.getElementById("entryForm"),
    dateIn: document.getElementById("entryDate"),
    coinsIn: document.getElementById("entryCoins"),
    targetIn: document.getElementById("targetGoal"),
    history: document.getElementById("historyBody"),
    stats: {
      total: document.getElementById("statTotal"),
      days: document.getElementById("statDays"),
      avg: document.getElementById("statAvg"),
      daysRem: document.getElementById("statDaysRemaining"),
      finish: document.getElementById("statFinish"),
      today: document.getElementById("todayGainLabel"),
      perc: document.getElementById("percentLabel"),
    },
    canvases: {
      combined: document.getElementById("combinedCanvas"),
      percent: document.getElementById("percentBarCanvas"),
    },
  };

  function init() {
    els.dateIn.valueAsDate = new Date();
    els.targetIn.value = state.target;

    els.form.onsubmit = (e) => {
      e.preventDefault();
      const date = els.dateIn.value;
      const coins = parseInt(els.coinsIn.value);
      const idx = state.entries.findIndex((en) => en.date === date);
      if (idx > -1) state.entries[idx].coins = coins;
      else state.entries.push({ date, coins });
      save();
      els.coinsIn.value = "";
    };

    els.targetIn.oninput = (e) => {
      state.target = parseInt(e.target.value) || 1;
      localStorage.setItem(GOAL_NAME, state.target);
      render();
    };

    document.getElementById("clearBtn").onclick = () => {
      if (confirm("Reset all data?")) {
        state.entries = [];
        save();
      }
    };
    document.getElementById("exportBtn").onclick = exportData;
    document.getElementById("importBtn").onclick = () =>
      document.getElementById("fileInput").click();
    document.getElementById("fileInput").onchange = importData;

    window.onresize = render;
    render();
  }

  function save() {
    state.entries.sort((a, b) => new Date(a.date) - new Date(b.date));
    localStorage.setItem(DB_NAME, JSON.stringify(state.entries));
    render();
  }

  function processData() {
    return state.entries.map((curr, i) => {
      const prev = state.entries[i - 1];
      const diff = prev ? curr.coins - prev.coins : curr.coins;
      return { ...curr, diff: diff < 0 ? 0 : diff };
    });
  }

  function render() {
    const data = processData();
    const total = data.length ? data[data.length - 1].coins : 0;
    const avg = data.length ? total / data.length : 0;
    const lastDiff = data.length ? data[data.length - 1].diff : 0;
    const rem = state.target - total;
    const perc = Math.min(100, Math.round((total / state.target) * 100));

    let daysToGoal = "--",
      finishDate = "--";
    if (rem > 0 && avg > 0) {
      const days = Math.ceil(rem / avg);
      daysToGoal = days;
      const d = new Date();
      d.setDate(d.getDate() + days);
      finishDate = d.toLocaleDateString(undefined, {
        month: "long",
        day: "numeric",
        year: "numeric",
      });
    } else if (total >= state.target) {
      daysToGoal = "0";
      finishDate = "Goal Achieved!";
    }

    els.stats.total.innerText = total.toLocaleString();
    els.stats.days.innerText = data.length;
    els.stats.avg.innerText = Math.round(avg).toLocaleString();
    els.stats.daysRem.innerText = daysToGoal;
    els.stats.finish.innerText = finishDate;
    els.stats.today.innerText = `Today: +${lastDiff}`;
    els.stats.perc.innerText = `${perc}%`;

    els.history.innerHTML = [...data]
      .reverse()
      .map(
        (e) => `
            <tr>
                <td>${e.date}</td>
                <td>${e.coins.toLocaleString()}</td>
                <td style="color:var(--success)">+${e.diff.toLocaleString()}</td>
                <td><button class="btn-danger" style="padding:2px 8px" onclick="window._del('${
                  e.date
                }')">×</button></td>
            </tr>
        `
      )
      .join("");

    drawCombined(data, avg);
    drawProgress(data);
  }

  window._del = (d) => {
    state.entries = state.entries.filter((e) => e.date !== d);
    save();
  };

  function getCanvas(can) {
    const dpr = window.devicePixelRatio || 1,
      r = can.getBoundingClientRect();
    can.width = r.width * dpr;
    can.height = r.height * dpr;
    const ctx = can.getContext("2d");
    ctx.scale(dpr, dpr);
    return { ctx, w: r.width, h: r.height };
  }

  function drawCombined(data, avg) {
    const { ctx, w, h } = getCanvas(els.canvases.combined);
    if (!data.length) return;
    const pad = 40,
      max = Math.max(...data.map((d) => d.diff), avg, 10) * 1.3;
    const getX = (i) => pad + (i * (w - 2 * pad)) / (data.length - 1 || 1);
    const getY = (v) => h - pad - (v * (h - 2 * pad)) / max;

    ctx.strokeStyle = "#3f3f46";
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(pad, getY(avg));
    ctx.lineTo(w - pad, getY(avg));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 2.5;

    for (let i = 1; i < data.length; i++) {
      ctx.strokeStyle = data[i].diff >= avg ? "#10b981" : "#ef4444";
      ctx.beginPath();
      ctx.moveTo(getX(i - 1), getY(data[i - 1].diff));
      ctx.lineTo(getX(i), getY(data[i].diff));
      ctx.stroke();
    }
    data.forEach((d, i) => {
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.arc(getX(i), getY(d.diff), 4, 0, 7);
      ctx.fill();
    });
  }

  function drawProgress(data) {
    const { ctx, w, h } = getCanvas(els.canvases.percent);
    if (!data.length) return;
    const pad = 40,
      target = state.target || 1;
    const max = Math.max(target, ...data.map((d) => d.coins)) * 1.1;
    const getX = (i) => pad + (i * (w - 2 * pad)) / (data.length - 1 || 1);
    const getY = (v) => h - pad - (v / max) * (h - 2 * pad);

    ctx.strokeStyle = "#success";
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(pad, getY(target));
    ctx.lineTo(w - pad, getY(target));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.moveTo(getX(0), h - pad);
    data.forEach((d, i) => ctx.lineTo(getX(i), getY(d.coins)));
    ctx.lineTo(getX(data.length - 1), h - pad);
    ctx.fillStyle = "rgba(56, 189, 248, 0.1)";
    ctx.fill();

    ctx.beginPath();
    data.forEach((d, i) => {
      if (i === 0) ctx.moveTo(getX(i), getY(d.coins));
      else ctx.lineTo(getX(i), getY(d.coins));
    });
    ctx.stroke();
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(state)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `rewards_backup.json`;
    a.click();
  }

  function importData(e) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const d = JSON.parse(ev.target.result);
      state.entries = d.entries || [];
      state.target = d.target || 10000;
      save();
    };
    reader.readAsText(e.target.files[0]);
  }

  init();
})();
