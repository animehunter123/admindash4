use std::fmt;

#[derive(Debug)]
enum AppError {
    NotFound(String),
    Empty,
}

impl fmt::Display for AppError {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            AppError::NotFound(name) => write!(f, "no item named {}", name),
            AppError::Empty => write!(f, "the list is empty"),
        }
    }
}

impl std::error::Error for AppError {}

fn find<'a>(items: &[&'a str], want: &str) -> Result<&'a str, AppError> {
    if items.is_empty() {
        return Err(AppError::Empty);
    }
    items.iter().find(|item| **item == want).copied()
        .ok_or_else(|| AppError::NotFound(want.to_string()))
}

fn main() {
    let items = ["board", "widgets"];
    match find(&items, "board") {
        Ok(item) => println!("found: {}", item),
        Err(e) => println!("error: {}", e),
    }
    match find(&items, "kanban") {
        Ok(item) => println!("found: {}", item),
        Err(e) => println!("error: {}", e),
    }
}
