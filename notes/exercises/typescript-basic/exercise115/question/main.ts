type PanelId = string | number;

function show(id: PanelId): void {
    // TODO: if id is a number, print "panel <id>"; if it is a
    // string, print "panel <id>" too — but use a typeof guard and
    // print "panel #" + id for numbers, "panel " + id for strings.
    console.log(id);
}

show(3);
show("board");
