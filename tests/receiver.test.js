/** @jest-environment jsdom */

function makeElements() {
    const elements = {
        "username-input": { value: "bob" },
        "video-call-div": { style: {} },
        "local-video": { srcObject: null },
        "remote-video": { srcObject: null }
    }

    document.getElementById = jest.fn((id) => elements[id])
    return elements
}

function makeStream() {
    const audioTrack = { enabled: true }
    const videoTrack = { enabled: true }

    return {
        getAudioTracks: () => [audioTrack],
        getVideoTracks: () => [videoTrack]
    }
}

function makePeerConnectionMock() {
    return jest.fn().mockImplementation(function(configuration) {
        this.configuration = configuration
        this.addStream = jest.fn()
        this.setLocalDescription = jest.fn()
        this.setRemoteDescription = jest.fn()
        this.addIceCandidate = jest.fn()
        this.createAnswer = jest.fn((success) => success({ type: "answer", sdp: "answer-sdp" }))
        this.onicecandidate = null
        this.onaddstream = null
    })
}

beforeEach(() => {
    jest.resetModules()
    jest.clearAllMocks()
    makeElements()
    global.WebSocket = jest.fn(() => ({ send: jest.fn(), onmessage: null }))
    global.navigator.getUserMedia = jest.fn((constraints, success, failure) => success(makeStream()))
    global.RTCPeerConnection = makePeerConnectionMock()
})

test("connect creates websocket and wires onmessage", () => {
    const receiver = require("../receiver/receiver.js")

    receiver.connect()

    expect(global.WebSocket).toHaveBeenCalledWith("ws://SERVER-IP-HERE:3000")
    expect(global.WebSocket.mock.results[0].value.onmessage).toEqual(expect.any(Function))

    global.WebSocket.mock.results[0].value.onmessage({
        data: JSON.stringify({ type: "noop" })
    })
})

test("joinCall sends join_call and sets up peer connection", () => {
    const receiver = require("../receiver/receiver.js")

    receiver.connect()
    receiver.joinCall()

    const peerConn = global.RTCPeerConnection.mock.instances[0]
    const ws = global.WebSocket.mock.results[0].value

    expect(global.navigator.getUserMedia).toHaveBeenCalled()
    expect(global.RTCPeerConnection).toHaveBeenCalledWith({
        iceServers: [
            {
                urls: [
                    "stun:stun.l.google.com:19302",
                    "stun:stun1.l.google.com:19302",
                    "stun:stun2.l.google.com:19302"
                ]
            }
        ]
    })
    expect(peerConn.addStream).toHaveBeenCalled()
    expect(ws.send).toHaveBeenCalledWith(JSON.stringify({
        type: "join_call",
        username: "bob"
    }))

    peerConn.onicecandidate({ candidate: null })
    expect(ws.send).toHaveBeenCalledTimes(1)

    peerConn.onicecandidate({ candidate: { candidate: "cand-1" } })
    expect(ws.send).toHaveBeenLastCalledWith(JSON.stringify({
        type: "send_candidate",
        candidate: { candidate: "cand-1" },
        username: "bob"
    }))

    peerConn.onaddstream({ stream: { id: "remote" } })
    expect(document.getElementById("remote-video").srcObject).toEqual({ id: "remote" })
    expect(document.getElementById("video-call-div").style.display).toBe("inline")
    expect(document.getElementById("local-video").srcObject).toBeTruthy()
})

test("handleSignallingData handles offer and candidate", () => {
    const receiver = require("../receiver/receiver.js")

    receiver.connect()
    receiver.joinCall()

    const peerConn = global.RTCPeerConnection.mock.instances[0]

    receiver.handleSignallingData({ type: "offer", offer: { sdp: "remote-offer" } })
    receiver.handleSignallingData({ type: "candidate", candidate: { candidate: "remote-candidate" } })

    expect(peerConn.setRemoteDescription).toHaveBeenCalledWith({ sdp: "remote-offer" })
    expect(peerConn.createAnswer).toHaveBeenCalled()
    expect(peerConn.setLocalDescription).toHaveBeenCalledWith({ type: "answer", sdp: "answer-sdp" })
    expect(global.WebSocket.mock.results[0].value.send).toHaveBeenCalledWith(JSON.stringify({
        type: "send_answer",
        answer: { type: "answer", sdp: "answer-sdp" },
        username: "bob"
    }))
    expect(peerConn.addIceCandidate).toHaveBeenCalledWith({ candidate: "remote-candidate" })
})

test("muteAudio and muteVideo toggle track enabled state", () => {
    const receiver = require("../receiver/receiver.js")

    receiver.connect()
    receiver.joinCall()

    const stream = document.getElementById("local-video").srcObject
    const audioTrack = stream.getAudioTracks()[0]
    const videoTrack = stream.getVideoTracks()[0]

    receiver.muteAudio()
    receiver.muteVideo()

    expect(audioTrack.enabled).toBe(false)
    expect(videoTrack.enabled).toBe(false)
})

test("joinCall logs getUserMedia errors", () => {
    const error = new Error("boom")
    global.navigator.getUserMedia = jest.fn((constraints, success, failure) => failure(error))
    const logSpy = jest.spyOn(console, "log").mockImplementation(() => {})
    const receiver = require("../receiver/receiver.js")

    receiver.connect()
    receiver.joinCall()

    expect(logSpy).toHaveBeenCalledWith(error)
    logSpy.mockRestore()
})

test("createAndSendAnswer logs createAnswer errors", () => {
    const error = new Error("answer boom")
    const logSpy = jest.spyOn(console, "log").mockImplementation(() => {})
    const receiver = require("../receiver/receiver.js")

    receiver.connect()
    receiver.joinCall()

    const peerConn = global.RTCPeerConnection.mock.instances[0]
    peerConn.createAnswer = jest.fn((success, failure) => failure(error))

    receiver.createAndSendAnswer()

    expect(logSpy).toHaveBeenCalledWith(error)
    logSpy.mockRestore()
})
