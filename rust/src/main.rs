use voca_core::{json, check, read_score, coach_reply};
fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    match a.first().map(|s| s.as_str()) {
        Some("check") if a.len() > 1 => println!("{}", json::check_json(&check(&a[1]))),
        Some("read") if a.len() > 2 => println!("{}", json::score_json(&read_score(&a[1], &a[2]))),
        Some("coach") if a.len() > 1 => println!("{}", json::s(&coach_reply(&a[1], a.get(2).map(|s| s.as_str()).unwrap_or("talk"), a.get(3).and_then(|s| s.parse().ok()).unwrap_or(0), a.get(4).map(|s| s.as_str()).unwrap_or(""), a.get(5).map(|s| s.as_str()).unwrap_or("pro")))),
        _ => eprintln!("usage: voca check \"text\" | read \"page\" \"heard\" | coach topic mode turn text [pro|con]"),
    }
}
