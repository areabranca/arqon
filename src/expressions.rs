use super::{Parser, Result};
/// Scalars have exponent zero. Lengths use millimetres internally.
#[derive(Clone, Copy)]
pub(super) struct Quantity(pub f64, pub i8);

impl Parser {
    pub(super) fn length(&mut self) -> Result<i64> {
        let Quantity(mm, p) = self.expr(0, 0)?;
        if p != 1 {
            return Err(self.error("A004", "Expected a length in m, cm or mm"));
        }
        if mm.abs() > 1e8 || (mm.round() - mm).abs() > 1e-7 {
            return Err(self.error("A005", "Use whole millimetres within 100 km"));
        }
        Ok(mm.round() as i64)
    }
    pub(super) fn bindings(&mut self) -> Result<()> {
        while self.peek() == "let" {
            self.take("let")?;
            let key = self.name()?;
            if self.values.contains_key(&key)
                || matches!(key.as_str(), "mm" | "cm" | "m" | "NaN" | "inf")
            {
                return Err(self.error("E001", "Duplicate or reserved variable"));
            }
            self.take("=")?;
            let q = self.expr(0, 0)?;
            self.values.insert(key, q);
        }
        Ok(())
    }
    fn expr(&mut self, min: u8, depth: u8) -> Result<Quantity> {
        if depth > 40 {
            return Err(self.error("E002", "Expression nested too deeply"));
        }
        let mut lhs = match self.peek() {
            "(" => {
                self.take("(")?;
                let inner = self.expr(0, depth + 1)?;
                self.take(")")?;
                inner
            }
            "-" => {
                self.take("-")?;
                let q = self.expr(3, depth + 1)?;
                Quantity(-q.0, q.1)
            }
            s if self.values.contains_key(s) => {
                let q = self.values[s];
                self.pos += 1;
                q
            }
            s if s.parse::<f64>().is_ok() => {
                let n = self.number()?;
                let factor = match self.peek() {
                    "m" => 1000.,
                    "cm" => 10.,
                    "mm" => 1.,
                    _ => 0.,
                };
                if factor == 0. {
                    Quantity(n, 0)
                } else {
                    self.pos += 1;
                    Quantity(n * factor, 1)
                }
            }
            _ => {
                return Err(self.error(
                    "E003",
                    "Expected a number, variable or previously defined property",
                ))
            }
        };
        loop {
            let op = self.peek().to_string();
            let precedence = match op.as_str() {
                "+" | "-" => 1,
                "*" | "/" => 2,
                _ => break,
            };
            if precedence < min {
                break;
            }
            self.pos += 1;
            let rhs = self.expr(precedence + 1, depth + 1)?;
            let invalid = || self.error("E004", "Incompatible dimensions in expression");
            lhs = match op.as_str() {
                "+" | "-" if lhs.1 != rhs.1 => return Err(invalid()),
                "+" => Quantity(lhs.0 + rhs.0, lhs.1),
                "-" => Quantity(lhs.0 - rhs.0, lhs.1),
                "*" if lhs.1 + rhs.1 <= 1 => Quantity(lhs.0 * rhs.0, lhs.1 + rhs.1),
                "/" if rhs.0 == 0. => return Err(self.error("E005", "Division by zero")),
                "/" if lhs.1 >= rhs.1 => Quantity(lhs.0 / rhs.0, lhs.1 - rhs.1),
                _ => return Err(invalid()),
            };
            if !lhs.0.is_finite() {
                return Err(self.error("E006", "Arithmetic overflow"));
            }
        }
        Ok(lhs)
    }
}
