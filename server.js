const Socket = require("websocket").server
const http = require("http")

const server = http.createServer((req, res) => {})

server.listen(3000, () => {
    console.log("Listening on port 3000...")
})

const webSocket = new Socket({
    httpServer: server,
    // Reject oversized frames to limit memory-exhaustion DoS.
    maxReceivedFrameSize: 64 * 1024,
    maxReceivedMessageSize: 256 * 1024,
    autoAcceptConnections: false
})

// Optional comma-separated allowlist of permitted WebSocket origins.
// When set, connections from any other origin are rejected (prevents
// Cross-Site WebSocket Hijacking). When unset, all origins are allowed
// and a warning is logged.
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map(o => o.trim())
    .filter(Boolean)

function isOriginAllowed(origin) {
    if (allowedOrigins.length === 0) {
        return true
    }
    return allowedOrigins.includes(origin)
}

let users = []

webSocket.on('request', (req) => {
    if (!isOriginAllowed(req.origin)) {
        console.warn("Rejected connection from disallowed origin:", req.origin)
        req.reject(403, "Forbidden origin")
        return
    }

    if (allowedOrigins.length === 0) {
        console.warn("ALLOWED_ORIGINS is not set; accepting WebSocket connections from any origin.")
    }

    const connection = req.accept(null, req.origin)

    connection.on('message', (message) => {
        if (message.type !== 'utf8' || !message.utf8Data) {
            return
        }

        let data
        try {
            data = JSON.parse(message.utf8Data)
        } catch (err) {
            console.warn("Ignoring malformed JSON message")
            return
        }

        if (data == null || typeof data !== 'object' ||
            typeof data.type !== 'string' || typeof data.username !== 'string') {
            return
        }

        const user = findUser(data.username)

        switch(data.type) {
            case "store_user":

                if (user != null) {
                    return
                }

                const newUser = {
                     conn: connection,
                     username: data.username
                }

                users.push(newUser)
                console.log(newUser.username)
                break
            case "store_offer":
                if (user == null)
                    return
                user.offer = data.offer
                break
            
            case "store_candidate":
                if (user == null) {
                    return
                }
                if (user.candidates == null)
                    user.candidates = []
                
                user.candidates.push(data.candidate)
                break
            case "send_answer":
                if (user == null) {
                    return
                }

                sendData({
                    type: "answer",
                    answer: data.answer
                }, user.conn)
                break
            case "send_candidate":
                if (user == null) {
                    return
                }

                sendData({
                    type: "candidate",
                    candidate: data.candidate
                }, user.conn)
                break
            case "join_call":
                if (user == null) {
                    return
                }

                sendData({
                    type: "offer",
                    offer: user.offer
                }, connection)
                
                const candidates = user.candidates || []
                candidates.forEach(candidate => {
                    sendData({
                        type: "candidate",
                        candidate: candidate
                    }, connection)
                })

                break
        }
    })

    connection.on('close', (reason, description) => {
        users.forEach(user => {
            if (user.conn == connection) {
                users.splice(users.indexOf(user), 1)
                return
            }
        })
    })
})

function sendData(data, conn) {
    conn.send(JSON.stringify(data))
}

function findUser(username) {
    for (let i = 0;i < users.length;i++) {
        if (users[i].username == username)
            return users[i]
    }
}