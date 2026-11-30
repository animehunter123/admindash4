const tabs = ["board", "widgets", "links"];
const show = (name: string): void => {
    for (const tab of tabs) {
        const section = document.getElementById(`sec-${tab}`);
        const button = document.getElementById(`tab-${tab}`);
        const active = tab === name;
        section?.classList.toggle("hidden", !active);
        button?.classList.toggle("active", active);
    }
};
for (const tab of tabs) {
    document.getElementById(`tab-${tab}`)?.addEventListener("click", () => show(tab));
}
show("board");
