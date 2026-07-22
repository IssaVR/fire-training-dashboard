(function () {
  if (typeof DATA === "undefined") return;

  var API_SESSIONS_URL = "https://fire-training-api-production.up.railway.app/api/sessions";
  var appliedIds = window.FTH_APPLIED_TRAINING_SESSION_IDS || new Set();
  window.FTH_APPLIED_TRAINING_SESSION_IDS = appliedIds;

  function clean(value, fallback) {
    return value === undefined || value === null || value === "" ? fallback : value;
  }

  function round(value) {
    return Math.round(Number(value || 0));
  }

  function dateOnly(value) {
    return String(value || "").split(" ")[0] || "-";
  }

  function minutesAgo(value) {
    var time = new Date(String(value || "").replace(" ", "T"));
    if (Number.isNaN(time.getTime())) return 1;
    return Math.max(1, Math.round((Date.now() - time.getTime()) / 60000));
  }

  function mistakeList(record) {
    return record.mistakes ? [record.mistakes] : [];
  }

  function recommendation(record) {
    return clean(record.recommendation, "Review the extinguisher choice and repeat the scenario.");
  }

  function passBreakdown(record) {
    var passed = record.result === "Pass";
    var aimed = Number(record.aimedSprayTime || 0);
    var aim = passed ? Math.max(7, Math.min(10, Math.round(aimed / 6 * 10))) : Math.max(2, Math.min(6, Math.round(aimed)));
    return {
      pull: passed ? 10 : 4,
      aim: aim,
      squeeze: passed ? 10 : 6,
      sweep: passed ? 10 : 3
    };
  }

  function applyTrainingRecords(records) {
    if (!Array.isArray(records) || records.length === 0) return false;

    var freshRecords = records.filter(function (record) {
      var id = clean(record.id, "");
      if (!id || appliedIds.has(id)) return false;
      appliedIds.add(id);
      return true;
    });

    if (freshRecords.length === 0) return false;

    var traineesById = new Map(DATA.trainees.map(function (trainee) { return [trainee.id, trainee]; }));
    freshRecords.forEach(function (record) {
      var traineeId = clean(record.traineeId, record.isGuest ? "GUEST" : "EMP-NA");
      var score = round(record.finalScore);
      var existing = traineesById.get(traineeId);

      if (existing) {
        existing.name_en = clean(record.traineeName, existing.name_en);
        existing.name_ar = clean(record.traineeName, existing.name_ar);
        existing.status = "Completed";
        existing.lastSession = dateOnly(record.completedAt);
        existing.score = score;
        existing.result = clean(record.result, "Fail");
        existing.email = record.isGuest ? "Guest login" : clean(record.employeeId, existing.email);
        return;
      }

      DATA.trainees.unshift({
        id: traineeId,
        name_en: clean(record.traineeName, "Guest"),
        name_ar: clean(record.traineeName, "Guest"),
        department: clean(record.department, "Safety"),
        status: "Completed",
        lastSession: dateOnly(record.completedAt),
        score: score,
        result: clean(record.result, "Fail"),
        email: record.isGuest ? "Guest login" : clean(record.employeeId, "N/A")
      });

      traineesById.set(traineeId, DATA.trainees[0]);
    });

    var sessionIds = new Set(DATA.sessions.map(function (session) { return session.id; }));
    var newSessions = freshRecords
      .filter(function (record) { return !sessionIds.has(record.id); })
      .map(function (record) {
        return {
          id: clean(record.id, "VR-SESSION"),
          traineeId: clean(record.traineeId, "GUEST"),
          scenario: clean(record.scenario, "Kitchen Fire"),
          fireClass: clean(record.fireClass, "Class K"),
          extinguisher: clean(record.selectedExtinguisher, "N/A"),
          correctExt: Boolean(record.correctExtinguisher),
          passScore: round(record.passScore),
          responseTime: round(record.responseTime),
          finalScore: round(record.finalScore),
          result: clean(record.result, "Fail"),
          date: clean(record.completedAt, "-")
        };
      });

    DATA.sessions = newSessions.concat(DATA.sessions);

    var reportIds = new Set(DATA.reports.map(function (report) { return report.id; }));
    var newReports = freshRecords
      .filter(function (record) { return !reportIds.has(clean(record.reportId, "R-" + record.id)); })
      .map(function (record) {
        return {
          id: clean(record.reportId, "R-" + record.id),
          sessionId: clean(record.id, "VR-SESSION"),
          traineeId: clean(record.traineeId, "GUEST"),
          employeeId: clean(record.employeeId, "N/A"),
          isGuest: Boolean(record.isGuest),
          scenario: clean(record.scenario, "Kitchen Fire"),
          fireClass: clean(record.fireClass, "Class K"),
          department: clean(record.department, "Safety"),
          difficulty: clean(record.difficulty, "Medium"),
          selectedExtinguisher: clean(record.selectedExtinguisher, "N/A"),
          correctExtinguisher: Boolean(record.correctExtinguisher),
          score: round(record.finalScore),
          passScore: round(record.passScore),
          responseTime: Number(record.responseTime || 0),
          totalTime: Number(record.totalTime || 0),
          sprayTime: Number(record.sprayTime || 0),
          aimedSprayTime: Number(record.aimedSprayTime || 0),
          completedAt: clean(record.completedAt, "-"),
          result: clean(record.result, "Fail"),
          mistakes_en: mistakeList(record),
          mistakes_ar: mistakeList(record),
          rec_en: recommendation(record),
          rec_ar: recommendation(record),
          passBreakdown: passBreakdown(record)
        };
      });

    DATA.reports = newReports.concat(DATA.reports);
    updateDashboardSummaries(freshRecords);
    return true;
  }

  function updateDashboardSummaries(records) {
    var totalSessions = DATA.sessions.length;
    var passedSessions = DATA.sessions.filter(function (session) { return session.result === "Pass"; }).length;
    var scoredSessions = DATA.sessions.filter(function (session) { return Number(session.finalScore) > 0; });
    var now = new Date();
    var today = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
    var trainingHours = records.reduce(function (sum, record) {
      return sum + Number(record.totalTime || 0) / 3600;
    }, 0);

    DATA.kpis.totalTrainees = DATA.trainees.length;
    DATA.kpis.completedSessions = totalSessions;
    DATA.kpis.averageScore = scoredSessions.length
      ? Math.round(scoredSessions.reduce(function (sum, session) { return sum + Number(session.finalScore || 0); }, 0) / scoredSessions.length)
      : 0;
    DATA.kpis.passRate = totalSessions ? Math.round(passedSessions / totalSessions * 100) : 0;
    DATA.kpis.trainingHours = Math.max(DATA.kpis.trainingHours, Math.round(DATA.kpis.trainingHours + trainingHours));
    DATA.kpis.todaysSessions = DATA.sessions.filter(function (session) { return String(session.date || "").slice(0, 10) === today; }).length;

    DATA.charts.passFail = {
      pass: DATA.kpis.passRate,
      fail: 100 - DATA.kpis.passRate
    };

    var kitchenSessions = DATA.sessions.filter(function (session) { return session.scenario === "Kitchen Fire"; });
    if (kitchenSessions.length) {
      var kitchenAverage = Math.round(kitchenSessions.reduce(function (sum, session) {
        return sum + Number(session.finalScore || 0);
      }, 0) / kitchenSessions.length);
      var kitchenChart = DATA.charts.scoreByScenario.find(function (item) { return item.scenario === "Kitchen Fire"; });
      if (kitchenChart) kitchenChart.value = kitchenAverage;
    }

    DATA.leaderboard = DATA.trainees
      .filter(function (trainee) { return Number(trainee.score) > 0; })
      .sort(function (a, b) { return Number(b.score) - Number(a.score); })
      .slice(0, 5)
      .map(function (trainee, index) {
        return {
          rank: index + 1,
          traineeId: trainee.id,
          score: trainee.score,
          sessions: DATA.sessions.filter(function (session) { return session.traineeId === trainee.id; }).length || 1
        };
      });

    DATA.activity = records
      .slice()
      .reverse()
      .map(function (record) {
        return {
          traineeId: clean(record.traineeId, "GUEST"),
          type: record.result === "Pass" ? "passed" : "failed",
          scenario: clean(record.scenario, "Kitchen Fire"),
          ago: minutesAgo(record.completedAt)
        };
      })
      .concat(DATA.activity)
      .slice(0, 8);
  }

  var localSource = window.FTH_TRAINING_SESSIONS || [];
  var localRecords = Array.isArray(localSource) ? localSource : localSource.sessions;
  applyTrainingRecords(localRecords);

  window.FTH_REFRESH_TRAINING_DATA = function () {
    return fetch(API_SESSIONS_URL, { cache: "no-store" })
      .then(function (response) {
        if (!response.ok) throw new Error("Could not load training sessions");
        return response.json();
      })
      .then(function (data) {
        if (applyTrainingRecords(data.sessions) && typeof window.__rerender === "function") {
          window.__rerender();
        }
      })
      .catch(function (error) {
        console.warn("Could not load Railway training data.", error);
      });
  };

  window.FTH_REFRESH_TRAINING_DATA();
})();
