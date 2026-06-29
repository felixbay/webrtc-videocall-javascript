/** @jest-environment jsdom */

function makeElements() {
    const elements = {
        "username-input": { value: "alice" },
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
        this.createOffer = jest.fn((success) => success({ type: "offer", sdp: "offer-sdp" }))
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
    const sender = require("../sender/sender.js")

    sender.connect()

    expect(global.WebSocket).toHaveBeenCalledWith("ws://SERVER-IP-HERE:3000")
    expect(global.WebSocket.mock.results[0].value.onmessage).toEqual(expect.any(Function))

    global.WebSocket.mock.results[0].value.onmessage({
        data: JSON.stringify({ type: "noop" })
    })
})

test("sendUsername sends store_user payload", () => {
    const sender = require("../sender/sender.js")

    sender.connect()
    sender.sendUsername()

    expect(global.WebSocket.mock.results[0].value.send).toHaveBeenCalledWith(JSON.stringify({
        type: "store_user",
        username: "alice"
    }))
})

test("startCall sets up peer connection and sends offer and candidate", () => {
    const sender = require("../sender/sender.js")

    sender.connect()
    sender.sendUsername()
    sender.startCall()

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
    expect(peerConn.setLocalDescription).toHaveBeenCalledWith({ type: "offer", sdp: "offer-sdp" })
    expect(ws.send).toHaveBeenCalledWith(JSON.stringify({
        type: "store_offer",
        offer: { type: "offer", sdp: "offer-sdp" },
        username: "alice"
    }))

    peerConn.onicecandidate({ candidate: null })
    expect(ws.send).toHaveBeenCalledTimes(2)

    peerConn.onicecandidate({ candidate: { candidate: "cand-1" } })
    expect(ws.send).toHaveBeenLastCalledWith(JSON.stringify({
        type: "store_candidate",
        candidate: { candidate: "cand-1" },
        username: "alice"
    }))

    peerConn.onaddstream({ stream: { id: "remote" } })
    expect(document.getElementById("remote-video").srcObject).toEqual({ id: "remote" })
    expect(document.getElementById("video-call-div").style.display).toBe("inline")
    expect(document.getElementById("local-video").srcObject).toBeTruthy()
})

test("handleSignallingData handles answer and candidate", () => {
    const sender = require("../sender/sender.js")

    sender.connect()
    sender.sendUsername()
    sender.startCall()

    const peerConn = global.RTCPeerConnection.mock.instances[0]

    sender.handleSignallingData({ type: "answer", answer: { sdp: "remote-answer" } })
    sender.handleSignallingData({ type: "candidate", candidate: { candidate: "remote-candidate" } })

    expect(peerConn.setRemoteDescription).toHaveBeenCalledWith({ sdp: "remote-answer" })
    expect(peerConn.addIceCandidate).toHaveBeenCalledWith({ candidate: "remote-candidate" })
})

test("muteAudio and muteVideo toggle track enabled state", () => {
    const sender = require("../sender/sender.js")

    sender.connect()
    sender.sendUsername()
    sender.startCall()

    const stream = document.getElementById("local-video").srcObject
    const audioTrack = stream.getAudioTracks()[0]
    const videoTrack = stream.getVideoTracks()[0]

    sender.muteAudio()
    sender.muteVideo()

    expect(audioTrack.enabled).toBe(false)
    expect(videoTrack.enabled).toBe(false)
})

test("startCall logs getUserMedia errors", () => {
    const error = new Error("boom")
    global.navigator.getUserMedia = jest.fn((constraints, success, failure) => failure(error))
    const logSpy = jest.spyOn(console, "log").mockImplementation(() => {})
    const sender = require("../sender/sender.js")

    sender.connect()
    sender.startCall()

    expect(logSpy).toHaveBeenCalledWith(error)
    logSpy.mockRestore()
})

test("createAndSendOffer logs createOffer errors", () => {
    const error = new Error("offer boom")
    const logSpy = jest.spyOn(console, "log").mockImplementation(() => {})
    const sender = require("../sender/sender.js")

    sender.connect()
    sender.sendUsername()
    sender.startCall()

    const peerConn = global.RTCPeerConnection.mock.instances[0]
    peerConn.createOffer = jest.fn((success, failure) => failure(error))

    sender.createAndSendOffer()

    expect(logSpy).toHaveBeenCalledWith(error)
    logSpy.mockRestore()
})
