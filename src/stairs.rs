use super::{Parser, Result, Room};

impl Parser {
    // An optional straight run, declared on the arrival floor.
    pub(super) fn stair(
        &mut self,
        previous: &str,
        lower: &[Room],
        upper: &[Room],
        rise: i64,
        clear: i64,
    ) -> Result<String> {
        if self.peek() != "stair" {
            return Ok("null".into());
        }
        self.take("stair")?;
        let id = self.name()?;
        self.take("{")?;
        self.take("room")?;
        let room = self.name()?;
        self.take("at")?;
        let (x, y) = self.pair()?;
        self.take("size")?;
        let (w, d) = self.pair()?;
        self.take("steps")?;
        let steps = self.number()?;
        if rise <= 0 || w <= 0 || d <= 0 || steps.fract() != 0. || !(2.0..=128.0).contains(&steps) {
            return Err(self.error(
                "S001",
                "Expected positive rise, width, run and 2–128 whole steps",
            ));
        }
        for rooms in [lower, upper] {
            if !rooms.iter().any(|r| {
                r.name == room
                    && !r.poly
                    && r.kind == "room"
                    && x >= r.x + clear
                    && y >= r.y + clear
                    && x + w <= r.x + r.w - clear
                    && y + d <= r.y + r.d - clear
            }) {
                return Err(self.error(
                    "S002",
                    "Stair must be inside the named room on both floors with clearance from walls",
                ));
            }
        }
        self.take("}")?;
        self.catalog.void(previous, &room, (w * d) as f64 / 1e6);
        let m = |n: i64| n as f64 / 1000.;
        Ok(format!(
            r#"{{"id":"{id}","room":"{room}","x":{},"y":{},"width":{},"depth":{},"rise":{},"steps":{steps}}}"#,
            m(x),
            m(y),
            m(w),
            m(d),
            m(rise)
        ))
    }
}
