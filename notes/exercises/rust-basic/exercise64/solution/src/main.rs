use std::cell::RefCell;
use std::rc::Rc;

enum List {
    Cons(i32, Box<List>),
    Nil,
}

fn len(list: &List) -> usize {
    match list {
        List::Cons(_, rest) => 1 + len(rest),
        List::Nil => 0,
    }
}

fn main() {
    let list = List::Cons(1, Box::new(List::Cons(2, Box::new(List::Cons(3, Box::new(List::Nil))))));
    println!("list length: {}", len(&list));
    let counter = Rc::new(RefCell::new(0));
    let a = Rc::clone(&counter);
    let b = Rc::clone(&counter);
    *a.borrow_mut() += 1;
    *b.borrow_mut() += 1;
    println!("counter: {}", *counter.borrow());
}
