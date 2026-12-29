import { app } from './app.js'
import { host, port } from './config.js'

const server = app.listen(port, host, () => console.log(`API: ${host}:${port}`))

// Хостинг просит остановиться: дослуживаем начатые запросы и выходим.
process.on('SIGTERM', () => {
    server.close(() => process.exit(0))
})
