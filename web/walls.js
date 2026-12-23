// Axis-aligned centre lines, in integer mm so touching edges compare exactly.
// Horizontal runs own the square at each junction. Vertical runs stop at it.
export function wallRuns(rooms) {
  const horizontal = new Map(), vertical = new Map()
  const mm = n => Math.round(n * 1000)
  function add(map, axis, start, end) {
    if (!map.has(axis)) map.set(axis, [])
    map.get(axis).push([start,end])
  }
  for (const r of rooms) {
    const x = mm(r.x), y = mm(r.y)
    const right = x + mm(r.width), top = y + mm(r.depth)
    for (const axis of [y,top]) add(horizontal,axis,x,right)
    for (const axis of [x,right]) add(vertical,axis,y,top)
  }
  const runs = []
  for (const map of [horizontal,vertical]) {
    for (const [axis,edges] of map) {
      const points = [...new Set(edges.flat())].sort((a,b)=>a-b)
      for (let i=1;i<points.length;i++) {
        const a=points[i-1], b=points[i]
        if (!edges.some(([lo,hi])=>lo<=a && hi>=b)) continue
        const last = runs.at(-1), alongX = map===horizontal
        if (alongX && last?.axis===axis && last.end===a) last.end=b
        else runs.push({alongX,axis,start:a,end:b})
      }
    }
  }
  return runs
}
