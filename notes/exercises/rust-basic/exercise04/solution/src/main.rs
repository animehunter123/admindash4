// A struct groups named fields. derive(Debug) lets {:?} print it.
#[derive(Debug)]
struct App {
    id: String,
    name: String,
    route: String,
    enabled: bool,
}

// An enum is one value that is exactly one of these variants.
#[derive(Debug, PartialEq)]
enum Role {
    User,
    Editor,
    Admin,
}

impl App {
    // An associated function (a "constructor" by convention).
    fn new(id: &str, name: &str, route: &str) -> App {
        App { id: id.to_string(), name: name.to_string(),
              route: route.to_string(), enabled: true }
    }
    // A method: &self means "borrow this App".
    fn url(&self) -> String {
        format!("http://localhost:9999{}", self.route)
    }
}

fn main() {
    let app = App::new("board", "Message Board", "/board");
    let role = Role::Admin;
    println!("{:?}", app);
    println!("{:?} -> {}", role, app.url());
    // match: handle every variant, or the compiler complains.
    let label = match role {
        Role::Admin => "can do everything",
        Role::Editor => "can edit",
        Role::User => "can read",
    };
    println!("admin {}", label);
}
