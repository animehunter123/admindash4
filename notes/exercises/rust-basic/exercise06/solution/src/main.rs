fn main() {
    let apps = vec!["copypasta", "remoteshell", "board", "widgets",
                    "kanban", "links", "buttonboard"];
    // .iter() borrows each item; .filter keeps matches;
    // .count() consumes the iterator.
    let with_o = apps.iter().filter(|name| name.contains('o')).count();
    println!("names with 'o': {}", with_o);
    // .map transforms each item; |name| is a closure (an inline
    // function). .for_each runs a side effect per item.
    apps.iter().map(|name| name.to_uppercase())
        .for_each(|upper| println!("{}", upper));
    // .filter + .map + .collect gathers results into a Vec.
    let long: Vec<String> = apps.iter()
        .filter(|name| name.len() > 6)
        .map(|name| name.to_string())
        .collect();
    println!("long names: {:?}", long);
}
