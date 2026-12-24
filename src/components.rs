//! Reusable rooms. Keep a cursor into the original opening expressions so
//! each expansion retains definition line numbers and uses the length parser.
use super::{walls::LocalOpening, Parser, Quantity, Result};
use std::collections::BTreeMap;

pub(super) struct Component {
    pub size: (i64, i64),
    pub finish: String,
    pub ceiling: String,
    openings: usize,
}

impl Parser {
    pub(super) fn components(&mut self) -> Result<BTreeMap<String, Component>> {
        let mut definitions = BTreeMap::new();
        while self.peek() == "component" {
            self.take("component")?;
            let key = self.name()?;
            if definitions.contains_key(&key) {
                return Err(self.error("C001", "Duplicate component name"));
            }
            self.take("{")?;
            self.take("size")?;
            let size = self.pair()?;
            if size.0 <= 0 || size.1 <= 0 {
                return Err(self.error("C002", "Component dimensions must be positive lengths"));
            }
            let finish = self.finish("finish")?;
            let ceiling = self.finish("ceiling")?;
            let openings = self.pos;
            self.local_openings(&key, size)?;
            self.take("}")?;
            definitions.insert(
                key,
                Component {
                    size,
                    finish,
                    ceiling,
                    openings,
                },
            );
        }
        Ok(definitions)
    }

    pub(super) fn instantiate(
        &mut self,
        def: &Component,
        name: &str,
        pending: &mut Vec<LocalOpening>,
    ) -> Result<(i64, i64)> {
        let mut width = None;
        let mut depth = None;
        while matches!(self.peek(), "width" | "depth") {
            let key = self.name()?;
            let slot = if key == "width" {
                &mut width
            } else {
                &mut depth
            };
            if slot.is_some() {
                return Err(self.error("C003", "Duplicate dimension override"));
            }
            let n = self.length()?;
            if n <= 0 {
                return Err(self.error("C002", "Instance dimensions must be positive lengths"));
            }
            *slot = Some(n);
        }
        let size = (width.unwrap_or(def.size.0), depth.unwrap_or(def.size.1));
        let cursor = self.pos;
        self.pos = def.openings;
        let expanded = self.local_openings(name, size);
        self.pos = cursor;
        pending.extend(expanded.map_err(|mut d| {
            d.message = format!("{name}: {}", d.message);
            d
        })?);
        Ok(size)
    }

    fn local_openings(&mut self, name: &str, size: (i64, i64)) -> Result<Vec<LocalOpening>> {
        // Dotted property keys cannot be declared by let. Save any room
        // named "self" so its floor bindings survive this temporary scope.
        let w = self
            .values
            .insert("self.width".into(), Quantity(size.0 as f64, 1));
        let d = self
            .values
            .insert("self.depth".into(), Quantity(size.1 as f64, 1));
        let result = self.read_local_openings(name);
        for (key, old) in [("self.width", w), ("self.depth", d)] {
            if let Some(q) = old {
                self.values.insert(key.into(), q);
            } else {
                self.values.remove(key);
            }
        }
        result
    }
}
