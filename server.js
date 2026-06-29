const Socket = require("websocket").server
const http = require("http")

let users = []

function sendData(data, conn) {
    conn.send(JSON.stringify(data))
}

function findUser(username) {
    for (let i = 0;i < users.length;i++) {
        if (users[i].username == username)
            return users[i]
    }
}

function handleMessage(data, connection) {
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

            user.candidates.forEach(candidate => {
                sendData({
                    type: "candidate",
                    candidate: candidate
                }, connection)
            })

            break
    }
}

function handleClose(connection) {
    users.forEach(user => {
        if (user.conn == connection) {
            users.splice(users.indexOf(user), 1)
            return
        }
    })
}

function start() {
    const server = http.createServer((req, res) => {})

    server.listen(3000, () => {
        console.log("Listening on port 3000...")
    })

    const webSocket = new Socket({ httpServer: server })

    webSocket.on('request', (req) => {
        const connection = req.accept()

        connection.on('message', (message) => {
            handleMessage(JSON.parse(message.utf8Data), connection)
        })

        connection.on('close', (reason, description) => {
            handleClose(connection)
        })
    })

    return { server, webSocket }
}

if (require.main === module) start()

module.exports = { start, handleMessage, handleClose, sendData, findUser, users }