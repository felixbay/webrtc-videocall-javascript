const server = require("../server.js")

function makeConnection() {
    return {
        sent: [],
        send(d) {
            this.sent.push(JSON.parse(d))
        }
    }
}

beforeEach(() => {
    server.users.length = 0
})

test("store_user stores unique users", () => {
    const conn = makeConnection()

    server.handleMessage({ type: "store_user", username: "a" }, conn)
    server.handleMessage({ type: "store_user", username: "a" }, conn)

    expect(server.users).toHaveLength(1)
    expect(server.users[0]).toMatchObject({ username: "a", conn })
})

test("store_offer stores offer for existing user and ignores unknown users", () => {
    const conn = makeConnection()

    server.handleMessage({ type: "store_user", username: "a" }, conn)
    server.handleMessage({ type: "store_offer", username: "a", offer: { x: 1 } }, conn)
    server.handleMessage({ type: "store_offer", username: "missing", offer: { x: 2 } }, conn)

    expect(server.users[0].offer).toEqual({ x: 1 })
    expect(server.users).toHaveLength(1)
})

test("store_candidate initializes and accumulates candidates", () => {
    const conn = makeConnection()

    server.handleMessage({ type: "store_user", username: "a" }, conn)
    server.handleMessage({ type: "store_candidate", username: "a", candidate: { c: 1 } }, conn)
    server.handleMessage({ type: "store_candidate", username: "a", candidate: { c: 2 } }, conn)
    server.handleMessage({ type: "store_candidate", username: "missing", candidate: { c: 3 } }, conn)

    expect(server.users[0].candidates).toEqual([{ c: 1 }, { c: 2 }])
})

test("send_answer sends to stored connection", () => {
    const conn = makeConnection()

    server.handleMessage({ type: "store_user", username: "a" }, conn)
    server.handleMessage({ type: "send_answer", username: "a", answer: { sdp: "answer" } }, makeConnection())

    expect(conn.sent).toEqual([{ type: "answer", answer: { sdp: "answer" } }])
})

test("send_candidate sends to stored connection", () => {
    const conn = makeConnection()

    server.handleMessage({ type: "store_user", username: "a" }, conn)
    server.handleMessage({ type: "send_candidate", username: "a", candidate: { c: 1 } }, makeConnection())

    expect(conn.sent).toEqual([{ type: "candidate", candidate: { c: 1 } }])
})

test("send_answer and send_candidate ignore unknown users", () => {
    const conn = makeConnection()

    server.handleMessage({ type: "send_answer", username: "missing", answer: { sdp: "answer" } }, conn)
    server.handleMessage({ type: "send_candidate", username: "missing", candidate: { c: 1 } }, conn)

    expect(conn.sent).toEqual([])
})

test("join_call sends offer and candidates to requester connection", () => {
    const storedConn = makeConnection()
    const requesterConn = makeConnection()

    server.handleMessage({ type: "store_user", username: "a" }, storedConn)
    server.handleMessage({ type: "store_offer", username: "a", offer: { sdp: "offer" } }, storedConn)
    server.handleMessage({ type: "store_candidate", username: "a", candidate: { c: 1 } }, storedConn)
    server.handleMessage({ type: "store_candidate", username: "a", candidate: { c: 2 } }, storedConn)

    server.handleMessage({ type: "join_call", username: "a" }, requesterConn)

    expect(requesterConn.sent).toEqual([
        { type: "offer", offer: { sdp: "offer" } },
        { type: "candidate", candidate: { c: 1 } },
        { type: "candidate", candidate: { c: 2 } }
    ])
})

test("join_call ignores unknown users", () => {
    const requesterConn = makeConnection()

    server.handleMessage({ type: "join_call", username: "missing" }, requesterConn)

    expect(requesterConn.sent).toEqual([])
})

test("findUser returns matching user or undefined", () => {
    const conn = makeConnection()

    server.handleMessage({ type: "store_user", username: "a" }, conn)

    expect(server.findUser("a")).toBe(server.users[0])
    expect(server.findUser("missing")).toBeUndefined()
})

test("sendData serializes payload to connection", () => {
    const conn = makeConnection()

    server.sendData({ type: "x", value: 1 }, conn)

    expect(conn.sent).toEqual([{ type: "x", value: 1 }])
})

test("handleClose removes matching user", () => {
    const connA = makeConnection()
    const connB = makeConnection()

    server.handleMessage({ type: "store_user", username: "a" }, connA)
    server.handleMessage({ type: "store_user", username: "b" }, connB)

    server.handleClose(connA)

    expect(server.users).toHaveLength(1)
    expect(server.users[0].username).toBe("b")
})

test("start creates the http server and websocket wiring", () => {
    jest.resetModules()

    const serverObj = { listen: jest.fn((port, cb) => cb()) }
    const createServer = jest.fn(() => serverObj)
    const socketInstance = { on: jest.fn() }
    const Socket = jest.fn(() => socketInstance)
    const connection = { on: jest.fn() }
    const req = { accept: jest.fn(() => connection) }

    jest.doMock("http", () => ({ createServer }))
    jest.doMock("websocket", () => ({ server: Socket }))

    const freshServer = require("../server.js")
    const result = freshServer.start()
    const requestHandler = socketInstance.on.mock.calls[0][1]

    expect(createServer).toHaveBeenCalledWith(expect.any(Function))
    expect(serverObj.listen).toHaveBeenCalledWith(3000, expect.any(Function))
    expect(Socket).toHaveBeenCalledWith({ httpServer: serverObj })
    expect(socketInstance.on).toHaveBeenCalledWith("request", expect.any(Function))

    requestHandler(req)
    expect(req.accept).toHaveBeenCalled()
    expect(connection.on).toHaveBeenCalledWith("message", expect.any(Function))
    expect(connection.on).toHaveBeenCalledWith("close", expect.any(Function))

    connection.on.mock.calls.find(([event]) => event === "message")[1]({
        utf8Data: JSON.stringify({ type: "store_user", username: "c" })
    })
    connection.on.mock.calls.find(([event]) => event === "close")[1]()

    expect(result).toEqual({ server: serverObj, webSocket: socketInstance })
})
