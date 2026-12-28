import { request } from 'node:http'
export function requestData(port, signal, command, parameters = {}) {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: '127.0.0.1',
        port,
        method: 'POST',
        path: '/',
        agent: false,
        signal: AbortSignal.any([signal, AbortSignal.timeout(3500)]),
        headers: { 'Content-Type': 'application/json' },
      },
      (res) => {
        const chunks = []
        let size = 0
        res.on('error', reject)
        res.on('data', (data) => {
          size += data.length
          if (size > 1048576) res.destroy(Error('Response too large'))
          else chunks.push(data)
        })
        res.on('end', () => {
          try {
            if (res.statusCode !== 200) throw Error('Unexpected HTTP status')
            const data = JSON.parse(Buffer.concat(chunks).toString())
            if (data.succeeded !== true || !data.result) throw Error('Command failed')
            resolve(data.result)
          } catch (error) {
            reject(error)
          }
        })
      },
    )
    req.on('error', reject)
    req.end(JSON.stringify({ command, parameters }))
  })
}
