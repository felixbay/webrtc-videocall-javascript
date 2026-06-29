const webSocket = new WebSocket("ws://SERVER-IP-HERE:3000")

webSocket.onmessage = (event) => {
    handleSignallingData(JSON.parse(event.data))
}

let username
let localStream
let peerConn

function sendData(data) {
    data.username = username
    webSocket.send(JSON.stringify(data))
}

const mediaConstraints = {
    video: {
        frameRate: 24,
        width: {
            min: 480, ideal: 720, max: 1280
        },
        aspectRatio: 1.33333
    },
    audio: true
}

const rtcConfiguration = {
    iceServers: [
        {
            "urls": ["stun:stun.l.google.com:19302",
            "stun:stun1.l.google.com:19302",
            "stun:stun2.l.google.com:19302"]
        }
    ]
}

function startVideoCall(candidateType, onReady) {
    document.getElementById("video-call-div")
    .style.display = "inline"

    navigator.getUserMedia(mediaConstraints, (stream) => {
        localStream = stream
        document.getElementById("local-video").srcObject = localStream

        peerConn = new RTCPeerConnection(rtcConfiguration)
        peerConn.addStream(localStream)

        peerConn.onaddstream = (e) => {
            document.getElementById("remote-video")
            .srcObject = e.stream
        }

        peerConn.onicecandidate = ((e) => {
            if (e.candidate == null)
                return
            sendData({
                type: candidateType,
                candidate: e.candidate
            })
        })

        onReady()
    }, (error) => {
        console.log(error)
    })
}

let isAudio = true
function muteAudio() {
    isAudio = !isAudio
    localStream.getAudioTracks()[0].enabled = isAudio
}

let isVideo = true
function muteVideo() {
    isVideo = !isVideo
    localStream.getVideoTracks()[0].enabled = isVideo
}
