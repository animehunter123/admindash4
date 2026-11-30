interface Score { name: string; score: number }

const scores: Score[] = [
    { name: "Ada", score: 99 },
    { name: "Grace", score: 70 },
    { name: "Lock", score: 42 },
];

const table = document.getElementById("scores");
if (table !== null) {
    const head = document.createElement("tr");
    for (const label of ["Name", "Score"]) {
        const th = document.createElement("th");
        th.textContent = label;
        head.appendChild(th);
    }
    table.appendChild(head);
    for (const s of scores) {
        const row = document.createElement("tr");
        const name = document.createElement("td");
        name.textContent = s.name;
        const score = document.createElement("td");
        score.textContent = String(s.score);
        row.appendChild(name);
        row.appendChild(score);
        table.appendChild(row);
    }
    const total = scores.reduce((sum, s) => sum + s.score, 0);
    const foot = document.createElement("tr");
    const label = document.createElement("td");
    label.textContent = "Average";
    const avg = document.createElement("td");
    avg.textContent = (total / scores.length).toFixed(2);
    foot.appendChild(label);
    foot.appendChild(avg);
    table.appendChild(foot);
}
