import type { PeerCertificate } from 'node:tls'
import type { Channel } from './single.js'

// Identidad y conexión ficticias. No se obtiene una credencial del operador.
export function fakeChannel(exchange: Channel['exchange']): Channel {
  return {
    address: '192.0.2.1', port: 443, authorized: true,
    certificate: { subjectaltname: 'DNS:integrate.api.nvidia.com' } as PeerCertificate,
    exchange,
  }
}
