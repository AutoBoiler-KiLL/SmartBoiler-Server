import { Hono } from 'hono'
import { createBunWebSocket } from 'hono/bun'
import type { ServerWebSocket } from 'bun'
import { WSContext } from 'hono/ws'

const { upgradeWebSocket, websocket } = createBunWebSocket<ServerWebSocket>()

const app = new Hono()
const activeWebSockets = new Map<string, WSContext<ServerWebSocket<undefined>>>()

enum ResponseStatus {
  OK = "OK", 
  MISSING_PARAMS = "Request is missing required parameters", 
  NO_ACTIVE_WS = "No active WebSocket for boiler", 
}

// Route to test the server is running
app.get('/', (c) => c.text('Hello, KiLL!'))

// Route to send a message to a boiler
app.get('/boiler/:boilerId/:command', (c) => {
  const boilerId = c.req.param('boilerId')
  const command = c.req.param('command')
  if (!boilerId || !command) return c.text(ResponseStatus.MISSING_PARAMS, 400)

  if (!activeWebSockets.has(boilerId)) return c.text(ResponseStatus.NO_ACTIVE_WS, 400)
  
  const sentMessageStatus = sendMessageToBoiler(boilerId, command)
  return c.text(sentMessageStatus, sentMessageStatus === ResponseStatus.OK ? 200 : 400)
})

// Route to open a WebSocket for a boiler
app.get('/ws/:boilerId', upgradeWebSocket((c) => {
  const boilerId = c.req.param('boilerId')
  if (!boilerId) throw new Error(ResponseStatus.MISSING_PARAMS)

  return {
    // On open, store the WebSocket in the activeWebSockets map
    onOpen(_, ws) {
      activeWebSockets.set(boilerId, ws)
      console.log(`WebSocket abierto para ${boilerId}`)
    },
    // On message, log the message
    onMessage(evt, _ws) {
      console.log(`Mensaje recibido de ${boilerId}: ${evt.data}`)
    },
    // On close, remove the WebSocket from the activeWebSockets map
    onClose() {
      activeWebSockets.delete(boilerId)
      console.log(`WebSocket cerrado para ${boilerId}`)
    },
  }
}))

// Send a message to a boiler via WebSocket
export function sendMessageToBoiler(boilerId: string, message: string) {
  const ws = activeWebSockets.get(boilerId)
  if (!ws) return ResponseStatus.NO_ACTIVE_WS
  ws.send(message)
  return ResponseStatus.OK
}

export default {
  fetch: app.fetch,
  websocket,
}