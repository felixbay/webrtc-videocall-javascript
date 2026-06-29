const Socket = require("websocket").server
const http = require("http")

const server = http.createServer((req, res) => {})

server.listen(3000, () => {
    console.log("Listening on port 3000...")
})

const webSocket = new Socket({ httpServer: server })

let users = []

webSocket.on('request', (req) => {
    const connection = req.accept()

    connection.on('message', (message) => {
        if (message.type !== 'utf8') {
            console.error("Ignoring non-utf8 message of type:", message.type)
            return
        }

        let data
        try {
            data = JSON.parse(message.utf8Data)
        } catch (error) {
            console.error("Failed to parse incoming message:", error)
            return
        }

        if (data == null || typeof data.type !== "string") {
            console.error("Ignoring malformed message:", data)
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
                
                if (user.candidates != null) {
                    user.candidates.forEach(candidate => {
                        sendData({
                            type: "candidate",
                            candidate: candidate
                        }, connection)
                    })
                }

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

    connection.on('error', (error) => {
        console.error("WebSocket connection error:", error)
    })
})

function sendData(data, conn) {
    try {
        conn.send(JSON.stringify(data))
    } catch (error) {
        console.error("Failed to send data:", error)
    }
}

function findUser(username) {
    for (let i = 0;i < users.length;i++) {
        if (users[i].username == username)
            return users[i]
    }
}