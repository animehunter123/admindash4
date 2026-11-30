use std::sync::mpsc;
use std::thread;

fn main() {
    let (tx, rx) = mpsc::channel();
    let tx1 = tx.clone();
    thread::spawn(move || {
        tx1.send((1..=5).sum::<i32>()).unwrap();
    });
    let tx2 = tx.clone();
    thread::spawn(move || {
        tx2.send((6..=10).sum::<i32>()).unwrap();
    });
    drop(tx);
    let mut total = 0;
    for partial in rx {
        total += partial;
    }
    println!("total: {}", total);
}
