//! Rules for the tubes and cables of derived runs. The SDK lays and measures the runs.
use super::{coordination::cable, model, Parser, Result};

/// A circuit name waits until every floor is known.
pub(super) struct Named {
    token: usize,
    circuit: String,
}

impl Parser {
    pub(super) fn installations(&mut self) -> Result<Vec<model::Installation>> {
        let mut rules: Vec<model::Installation> = vec![];
        while self.peek() == "installation" {
            self.take("installation")?;
            let id = self.name()?;
            if rules.iter().any(|r| r.id == id) {
                return Err(self.error("R001", "Duplicate installation name"));
            }
            self.take("{")?;
            self.take("system")?;
            let start = self.pos;
            let mut networks = vec![];
            for token in self.items()? {
                self.pos = token;
                let s = self.system()?;
                if networks.contains(&s) {
                    self.pos = token;
                    return Err(self.error("N001", "Repeated service system"));
                }
                networks.push(s);
            }
            self.close_items(start)?;
            let wired = networks.iter().all(|s| cable(*s));
            if !wired && networks.iter().any(|s| cable(*s)) {
                self.pos = start;
                return Err(self.error("R001", "Keep cable and pipe systems in separate rules"));
            }
            let mut circuits = vec![];
            if self.peek() == "circuit" {
                if !wired {
                    return Err(self.error("R001", "Only cable systems have circuits"));
                }
                self.take("circuit")?;
                let start = self.pos;
                for token in self.items()? {
                    self.pos = token;
                    let circuit = self.name()?;
                    self.circuits.push(Named {
                        token,
                        circuit: circuit.clone(),
                    });
                    circuits.push(circuit);
                }
                self.close_items(start)?;
            }
            let clash = rules.iter().any(|r| {
                r.networks.iter().any(|s| networks.contains(s))
                    && match &r.circuits {
                        None => circuits.is_empty(),
                        Some(c) => c.iter().any(|c| circuits.contains(c)),
                    }
            });
            if clash {
                self.pos = start;
                return Err(self.error("R001", "Another rule covers this system or circuit"));
            }
            let route = if self.peek() == "route" {
                self.take("route")?;
                let route = model::RouteLevel::from_token(self.peek())
                    .ok_or_else(|| self.error("R002", "Route runs along the ceiling or floor"))?;
                self.pos += 1;
                Some(route)
            } else {
                None
            };
            let tube = self.linear("tube")?;
            let tube_diameter = if self.peek() == "diameter" {
                self.take("diameter")?;
                let d = self.length()?;
                if d <= 0 {
                    return Err(self.error("R002", "Tube diameter must be positive"));
                }
                Some(d as f64 / 1000.)
            } else {
                None
            };
            if self.peek() == "cable" && !wired {
                return Err(self.error("R001", "Only cable systems have cables"));
            }
            let cable = self.linear("cable")?;
            let mut wires = 1;
            if self.peek() == "wires" {
                self.take("wires")?;
                let n = self.number()?;
                if cable.is_none() || n.fract() != 0. || !(1.0..=64.0).contains(&n) {
                    return Err(self.error("R002", "Use 1 to 64 whole wires after a cable"));
                }
                wires = n as u32;
            }
            let section = self.rating("section", &["mm2", "mm²"], wired)?;
            let breaker = self.rating("breaker", &["A"], wired)?;
            let rcd = self.rating("rcd", &["mA"], wired)?;
            self.take("}")?;
            rules.push(model::Installation {
                id,
                networks,
                circuits: (!circuits.is_empty()).then_some(circuits),
                route,
                tube,
                tube_diameter,
                cable,
                section,
                breaker,
                rcd,
                wires,
            });
        }
        Ok(rules)
    }
    /// Token positions of one item or of a bracketed list.
    pub(super) fn items(&mut self) -> Result<Vec<usize>> {
        if self.peek() != "[" {
            return Ok(vec![self.pos]);
        }
        let mut found = vec![];
        loop {
            self.pos += 1;
            found.push(self.pos);
            self.pos += 1;
            match self.tokens.get(self.pos).map(|t| t.1.as_str()) {
                Some(",") => {}
                Some("]") => return Ok(found),
                _ => {
                    self.pos = self.pos.min(self.tokens.len() - 1);
                    return Err(self.error("A001", "Expected ]"));
                }
            }
        }
    }
    /// Step over the closing bracket of a list that began at `start`.
    pub(super) fn close_items(&mut self, start: usize) -> Result<()> {
        if self.tokens[start].1 == "[" {
            self.take("]")?;
        }
        Ok(())
    }
    /// A declared electrical rating with its unit.
    fn rating(&mut self, key: &str, units: &[&str], wired: bool) -> Result<Option<f64>> {
        if self.peek() != key {
            return Ok(None);
        }
        if !wired {
            return Err(self.error("R001", "Only cable systems have electrical ratings"));
        }
        self.take(key)?;
        let v = self.number()?;
        if v <= 0. || v > 10_000. || !units.contains(&self.peek()) {
            return Err(self.error(
                "R002",
                &format!("Expected a positive value in {}", units[0]),
            ));
        }
        self.pos += 1;
        Ok(Some(v))
    }
    /// A material sold by length. Unpriced materials are accepted.
    fn linear(&mut self, key: &str) -> Result<Option<String>> {
        if self.peek() != key {
            return Ok(None);
        }
        self.take(key)?;
        let token = self.pos;
        let id = self.material_name()?;
        if !self.catalog.by_length(&id) {
            self.pos = token;
            return Err(self.error("R003", "Tubes and cables need a price per metre"));
        }
        Ok(Some(id))
    }
    pub(super) fn check_circuits(&mut self, floors: &[model::Floor]) -> Result<()> {
        let resume = self.pos;
        for named in std::mem::take(&mut self.circuits) {
            let known = floors
                .iter()
                .flat_map(|f| f.members.iter().flatten())
                .any(|m| m.circuit.as_ref() == Some(&named.circuit));
            if !known {
                self.pos = named.token;
                return Err(self.error("R001", "No point uses this circuit"));
            }
        }
        self.pos = resume;
        Ok(())
    }
}
