function _getReportId() {
  try {
    return new URLSearchParams(window.location.search).get("id");
  } catch (error) {
    return null;
  }
}

function safeText(value, fallback) {
  return value === undefined || value === null || value === "" ? fallback : value;
}

function seconds(value) {
  return Number(value || 0).toFixed(1) + "s";
}

function passRow(labelKey, value) {
  var color = value >= 8 ? "bg-success-500" : value >= 5 ? "bg-safety-400" : "bg-danger-500";
  return '<div class="bg-navy-900 rounded-lg border border-navy-700 p-4"><div class="flex justify-between items-center mb-2"><span class="text-sm font-medium text-gray-200">' + t(labelKey) + '</span><span class="text-xs font-semibold text-gray-400">' + num(value) + "/" + num(10) + '</span></div><div class="w-full bg-navy-700 rounded-full h-2.5 overflow-hidden"><div class="h-2.5 rounded-full ' + color + ' transition-all duration-1000 ease-out" style="width:' + value / 10 * 100 + '%"></div></div></div>';
}

function infoRow(label, value) {
  return '<div class="flex justify-between items-center py-3 border-b border-navy-700 last:border-0 gap-4"><span class="text-sm text-gray-400">' + esc(label) + '</span><span class="text-sm font-medium text-white text-end">' + value + "</span></div>";
}

function metricCard(label, value, iconName) {
  return '<div class="bg-navy-900 rounded-lg border border-navy-700 p-4"><div class="flex items-center gap-2 text-gray-400 text-xs mb-2">' + icon(iconName, "w-4 h-4 text-fire-500") + '<span>' + esc(label) + '</span></div><p class="text-xl font-bold text-white">' + esc(value) + "</p></div>";
}

function buildReportLines(report, traineeName) {
  var mistakes = reportMistakes(report);
  var lines = [
    "Fire Training Hub - Performance Report",
    "",
    "Report ID: " + safeText(report.id, "-"),
    "Session ID: " + safeText(report.sessionId, "-"),
    "Trainee Name: " + traineeName,
    "Employee ID: " + safeText(report.employeeId, "-"),
    "Department: " + safeText(report.department, "-"),
    "Completed At: " + safeText(report.completedAt, "-"),
    "",
    "Scenario: " + safeText(report.scenario, "-"),
    "Fire Class: " + safeText(report.fireClass, "-"),
    "Difficulty: " + safeText(report.difficulty, "-"),
    "Selected Extinguisher: " + safeText(report.selectedExtinguisher, "-"),
    "Correct Extinguisher: " + (report.correctExtinguisher ? "Yes" : "No"),
    "",
    "Result: " + safeText(report.result, "-"),
    "Final Score: " + safeText(report.score, 0) + "/100",
    "PASS Score: " + safeText(report.passScore, 0) + "/40",
    "Response Time: " + seconds(report.responseTime),
    "Total Training Time: " + seconds(report.totalTime),
    "Spray Time: " + seconds(report.sprayTime),
    "Aimed Spray Time: " + seconds(report.aimedSprayTime),
    "",
    "P.A.S.S. Breakdown:",
    "Pull: " + safeText(report.passBreakdown.pull, 0) + "/10",
    "Aim: " + safeText(report.passBreakdown.aim, 0) + "/10",
    "Squeeze: " + safeText(report.passBreakdown.squeeze, 0) + "/10",
    "Sweep: " + safeText(report.passBreakdown.sweep, 0) + "/10",
    "",
    "Mistakes:"
  ];

  if (mistakes.length) {
    mistakes.forEach(function (mistake) {
      lines.push("- " + mistake);
    });
  } else {
    lines.push("- No mistakes recorded.");
  }

  lines.push("");
  lines.push("Recommendation:");
  lines.push(reportRec(report));
  lines.push("");
  lines.push("Score note:");
  lines.push("Current scoring uses extinguisher selection and response time. Spray and aim metrics are stored for trainer review.");

  return lines;
}

function wrapPdfText(text, maxLength) {
  var words = String(text).replace(/[^\x20-\x7E]/g, "").split(/\s+/);
  var lines = [];
  var current = "";

  words.forEach(function (word) {
    var next = current ? current + " " + word : word;
    if (next.length > maxLength && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  });

  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function pdfEscape(text) {
  return String(text).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function createSimplePdf(lines) {
  var pdfLines = [];
  lines.forEach(function (line) {
    wrapPdfText(line, 78).forEach(function (wrapped) {
      pdfLines.push(wrapped);
    });
  });

  var commands = ["BT", "/F1 11 Tf", "50 800 Td", "14 TL"];
  pdfLines.slice(0, 52).forEach(function (line, index) {
    if (index === 0) commands.push("/F1 18 Tf");
    if (index === 1) commands.push("/F1 11 Tf");
    commands.push("(" + pdfEscape(line) + ") Tj");
    commands.push("T*");
  });
  commands.push("ET");

  var stream = commands.join("\n");
  var objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream"
  ];

  var body = "%PDF-1.4\n";
  var offsets = [0];
  objects.forEach(function (object, index) {
    offsets.push(body.length);
    body += index + 1 + " 0 obj\n" + object + "\nendobj\n";
  });

  var xrefStart = body.length;
  body += "xref\n0 " + (objects.length + 1) + "\n";
  body += "0000000000 65535 f \n";
  for (var i = 1; i < offsets.length; i++) {
    body += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  }
  body += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\n";
  body += "startxref\n" + xrefStart + "\n%%EOF";

  return new Blob([body], { type: "application/pdf" });
}

function downloadReportPdf(report, traineeName) {
  var blob = createSimplePdf(buildReportLines(report, traineeName));
  var link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "training-report-" + safeText(report.id, "report") + ".pdf";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(function () {
    URL.revokeObjectURL(link.href);
  }, 1000);
}

function renderReportDetail(container) {
  var reportId = _getReportId();
  var report = DATA.reports.find(function (item) { return item.id === reportId; }) || DATA.reports[0];
  var passed = report.result === "Pass";
  var scoreColor = passed ? "text-success-500" : "text-danger-500";
  var scoreBorder = passed ? "border-success-500/30" : "border-danger-500/30";
  var mistakes = reportMistakes(report);
  var breakdown = report.passBreakdown || { pull: 0, aim: 0, squeeze: 0, sweep: 0 };
  var trainee = nameById(report.traineeId);

  var mistakesHtml = mistakes.length
    ? '<ul class="space-y-3">' + mistakes.map(function (mistake) {
      return '<li class="flex items-start gap-3 text-sm text-gray-300">' + icon("triangle-alert", "w-4 h-4 text-danger-500 mt-0.5 flex-shrink-0") + "<span>" + esc(mistake) + "</span></li>";
    }).join("") + "</ul>"
    : '<div class="flex items-center gap-3 text-sm text-success-500">' + icon("check-circle", "w-5 h-5 flex-shrink-0") + "<span>" + t("report.perfect") + "</span></div>";

  container.innerHTML =
    '<div class="space-y-6 fade-in max-w-6xl mx-auto">' +
      '<div class="flex flex-wrap gap-4 justify-between items-center">' +
        '<a href="reports.html" class="inline-flex items-center text-sm font-medium text-gray-400 hover:text-white transition-colors">' + icon("arrow-left", "w-4 h-4 me-2 rtl-flip") + t("report.back") + "</a>" +
        '<button id="downloadPdfBtn" class="inline-flex items-center justify-center font-medium rounded-lg transition-colors px-4 py-2 text-sm bg-navy-700 text-white hover:bg-navy-600 border border-navy-600">' + icon("download", "w-4 h-4 me-2") + t("report.export") + "</button>" +
      "</div>" +
      '<div class="bg-navy-800 rounded-xl border border-navy-600 p-6">' +
        '<div class="flex flex-wrap gap-4 justify-between items-start">' +
          '<div class="flex items-center gap-4"><div class="p-3 bg-navy-700 rounded-xl text-fire-500">' + icon("file-text", "w-7 h-7") + '</div><div><h2 class="text-2xl font-bold text-white">' + t("report.title") + '</h2><p class="text-gray-400 mt-1">' + esc(trainee) + " &middot; " + t("scn." + report.scenario) + "</p></div></div>" +
          statusBadge(report.result) +
        "</div>" +
      "</div>" +
      '<div class="grid grid-cols-1 lg:grid-cols-3 gap-6">' +
        '<div class="bg-navy-800 rounded-xl border border-navy-600 p-6 lg:col-span-1"><h3 class="text-lg font-semibold text-white mb-4">' + t("report.information") + "</h3>" +
          infoRow("Report ID", esc(report.id)) +
          infoRow("Session ID", esc(safeText(report.sessionId, "-"))) +
          infoRow("Trainee Name", esc(trainee)) +
          infoRow("Employee ID", esc(safeText(report.employeeId, "-"))) +
          infoRow("Department", esc(safeText(report.department, "-"))) +
          infoRow("Completed At", esc(safeText(report.completedAt, "-"))) +
        "</div>" +
        '<div class="bg-navy-800 rounded-xl border border-navy-600 p-6 lg:col-span-2 flex flex-col items-center justify-center text-center"><p class="text-sm text-gray-400 mb-4">' + t("report.totalScore") + '</p><div class="w-40 h-40 rounded-full border-8 ' + scoreBorder + ' flex items-center justify-center mb-4"><span class="text-5xl font-bold ' + scoreColor + '">' + num(report.score) + '</span></div><p class="text-sm ' + scoreColor + ' font-medium flex items-center gap-2">' + icon(passed ? "check-circle" : "triangle-alert", "w-4 h-4") + (passed ? t("report.passed") : t("report.failed")) + "</p></div>" +
      "</div>" +
      '<div class="bg-navy-800 rounded-xl border border-navy-600 p-6"><h3 class="text-lg font-semibold text-white mb-6">Training Data</h3><div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">' +
        metricCard("Selected Extinguisher", safeText(report.selectedExtinguisher, "-"), "flame") +
        metricCard("Fire Class", safeText(report.fireClass, "-"), "triangle-alert") +
        metricCard("Correct Choice", report.correctExtinguisher ? "Yes" : "No", report.correctExtinguisher ? "check-circle" : "x") +
        metricCard("PASS Score", safeText(report.passScore, 0) + "/40", "target") +
        metricCard("Response Time", seconds(report.responseTime), "clock") +
        metricCard("Total Time", seconds(report.totalTime), "clock") +
        metricCard("Spray Time", seconds(report.sprayTime), "activity") +
        metricCard("Aimed Spray Time", seconds(report.aimedSprayTime), "target") +
      "</div></div>" +
      '<div class="bg-navy-800 rounded-xl border border-navy-600 p-6"><h3 class="text-lg font-semibold text-white mb-6">' + t("report.passBreakdown") + '</h3><div class="grid grid-cols-1 md:grid-cols-2 gap-4">' + passRow("report.pull", breakdown.pull) + passRow("report.aim", breakdown.aim) + passRow("report.squeeze", breakdown.squeeze) + passRow("report.sweep", breakdown.sweep) + "</div></div>" +
      '<div class="grid grid-cols-1 lg:grid-cols-2 gap-6"><div class="bg-navy-800 rounded-xl border border-navy-600 p-6"><div class="flex items-center gap-2 mb-5">' + icon("triangle-alert", "w-5 h-5 text-danger-500") + '<h3 class="text-lg font-semibold text-white">' + t("report.mistakesTitle") + "</h3></div>" + mistakesHtml + '</div><div class="bg-navy-800 rounded-xl border border-navy-600 p-6"><div class="flex items-center gap-2 mb-5">' + icon("award", "w-5 h-5 text-fire-500") + '<h3 class="text-lg font-semibold text-white">' + t("report.recommendation") + '</h3></div><p class="text-sm text-gray-300 leading-relaxed bg-navy-900 rounded-lg border border-navy-700 p-4">' + esc(reportRec(report)) + "</p></div></div>" +
      '<div class="bg-navy-800 rounded-xl border border-navy-600 p-6"><h3 class="text-lg font-semibold text-white mb-3">Score Calculation</h3><p class="text-sm text-gray-300 leading-relaxed">Current scoring uses extinguisher selection and response time. Wet Chemical can pass, with a response-time penalty after 10 seconds. CO2 and Water are marked as wrong choices. Spray and aim values are saved here for trainer review and can be added into the score formula later.</p></div>' +
    "</div>";

  document.getElementById("downloadPdfBtn").addEventListener("click", function () {
    downloadReportPdf(report, trainee);
  });
}

document.addEventListener("DOMContentLoaded", function () {
  App.start("reports", renderReportDetail, "reports.searchPlaceholder");
});
