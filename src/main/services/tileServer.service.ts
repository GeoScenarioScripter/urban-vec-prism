import Fastify from 'fastify'
import cors from '@fastify/cors'
import BetterSqlite3 from 'better-sqlite3'
import net from 'net'
import { getDb } from '../db/connection'

const dbHandles = new Map<string, BetterSqlite3.Database>()

function getMbtilesDb(mbtilesPath: string): BetterSqlite3.Database {
  let handle = dbHandles.get(mbtilesPath)
  if (!handle) {
    handle = new BetterSqlite3(mbtilesPath, { readonly: true })
    dbHandles.set(mbtilesPath, handle)
  }
  return handle
}

async function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      server.close(() => {
        if (addr && typeof addr === 'object') resolve(addr.port)
        else reject(new Error('Could not find free port'))
      })
    })
  })
}

export async function startTileServer(): Promise<number> {
  const port = await findFreePort()
  const fastify = Fastify({ logger: false })

  await fastify.register(cors, { origin: '*' })

  fastify.get<{
    Params: { datasetId: string; z: string; x: string; yz: string }
  }>('/tiles/:datasetId/:z/:x/:yz', async (request, reply) => {
    const { datasetId, z, x, yz } = request.params
    const y = yz.replace('.pbf', '')
    const zi = parseInt(z, 10)
    const xi = parseInt(x, 10)
    const yi = parseInt(y, 10)

    const metaDb = getDb()
    const row = metaDb
      .prepare('SELECT mbtiles_path, tile_status FROM datasets WHERE id = ?')
      .get(datasetId) as { mbtiles_path: string | null; tile_status: string } | undefined

    if (!row?.mbtiles_path || row.tile_status !== 'ready') {
      return reply.code(404).send()
    }

    try {
      const tileDb = getMbtilesDb(row.mbtiles_path)
      // MBTiles uses TMS y (flipped)
      const tmsY = Math.pow(2, zi) - 1 - yi
      const tileRow = tileDb
        .prepare('SELECT tile_data FROM tiles WHERE zoom_level=? AND tile_column=? AND tile_row=?')
        .get(zi, xi, tmsY) as { tile_data: Buffer } | undefined

      if (!tileRow) return reply.code(204).send()

      reply
        .header('Content-Type', 'application/x-protobuf')
        .header('Content-Encoding', 'gzip')
        .send(tileRow.tile_data)
    } catch {
      return reply.code(500).send()
    }
  })

  await fastify.listen({ port, host: '127.0.0.1' })
  return port
}
