fn main() -> std::io::Result<()> {
    let path = std::env::args().nth(1).expect("usage: arqon file.arq");
    match arqon::compile(&std::fs::read_to_string(path)?) {
        Ok(json) => println!("{json}"),
        Err(json) => {
            println!("{json}");
            std::process::exit(1)
        }
    }
    Ok(())
}
