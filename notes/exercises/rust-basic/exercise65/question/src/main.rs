use std::sync::mpsc;
use std::thread;

fn main() {
    let (tx, rx) = mpsc::channel();
    // TODO: spawn two threads: one sums 1..=5, one sums 6..=10,
    // each sends its partial sum on a cloned sender.
    drop(tx);
    let mut total = 0;
    for partial in rx {
        total += partial;
    }
    println!("total: {}", total);
}
