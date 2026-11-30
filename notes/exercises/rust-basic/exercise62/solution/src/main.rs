fn main() {
    let groups = vec![vec![1, 2], vec![3, 4]];
    let total: i32 = groups.iter().flat_map(|g| g.iter()).sum();
    println!("total: {}", total);
    let names = ["Lock", "Ada"];
    let scores = [42, 99];
    for (i, (name, score)) in names.iter().zip(scores.iter()).enumerate() {
        println!("{}. {}: {}", i + 1, name, score);
    }
}
