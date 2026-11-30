use std::cell::RefCell;
use std::rc::Rc;

enum List {
    Cons(i32, Box<List>),
    Nil,
}

fn len(list: &List) -> usize {
    // TODO: count the Cons nodes recursively.
    0
}

fn main() {
    let list = List::Cons(1, Box::new(List::Cons(2, Box::new(List::Cons(3, Box::new(List::Nil))))));
    println!("list length: {}", len(&list));
    let counter = Rc::new(RefCell::new(0));
    // TODO: clone the Rc twice, bump the counter through each clone,
    // then print the final value.
    println!("counter: {}", counter.borrow());
}
