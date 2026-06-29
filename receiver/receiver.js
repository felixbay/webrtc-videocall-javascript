const webSocket = new WebSocket("ws://SERVER-IP-HERE:3000")

webSocket.onmessage = (event) => {
    let data
    try {
        data = JSON.parse(event.data)
    } catch (error) {
        console.error("Failed to parse signalling message:", error)
        return
    }

    handleSignallingData(data)
}

webSocket.onerror = (event) => {
    console.error("WebSocket error:", event)
}

webSocket.onclose = () => {
    console.log("WebSocket closed")
}

function handleSignallingData(data) {
    switch (data.type) {
        case "offer":
            peerConn.setRemoteDescription(data.offer).catch((error) => {
                console.error("Failed to set remote description:", error)
            })
            createAndSendAnswer()
            break
        case "candidate":
            peerConn.addIceCandidate(data.candidate).catch((error) => {
                console.error("Failed to add ICE candidate:", error)
            })
    }
}

function createAndSendAnswer () {
    peerConn.createAnswer((answer) => {
        peerConn.setLocalDescription(answer).catch((error) => {
            console.error("Failed to set local description:", error)
        })
        sendData({
            type: "send_answer",
            answer: answer
        })
    }, error => {
        console.error("Failed to create answer:", error)
        alert("Failed to create answer: " + error)
    })
}

function sendData(data) {
    data.username = username
    webSocket.send(JSON.stringify(data))
}


let localStream
let peerConn
let username

function joinCall() {

    username = document.getElementById("username-input").value

    document.getElementById("video-call-div")
    .style.display = "inline"

    navigator.getUserMedia({
        video: {
            frameRate: 24,
            width: {
                min: 480, ideal: 720, max: 1280
            },
            aspectRatio: 1.33333
        },
        audio: true
    }, (stream) => {
        localStream = stream
        document.getElementById("local-video").srcObject = localStream

        let configuration = {
            iceServers: [
                {
                    "urls": ["stun:stun.l.google.com:19302", 
                    "stun:stun1.l.google.com:19302", 
                    "stun:stun2.l.google.com:19302"]
                }
            ]
        }

        peerConn = new RTCPeerConnection(configuration)
        peerConn.addStream(localStream)

        peerConn.onaddstream = (e) => {
            document.getElementById("remote-video")
            .srcObject = e.stream
        }

        peerConn.onicecandidate = ((e) => {
            if (e.candidate == null)
                return
            
            sendData({
                type: "send_candidate",
                candidate: e.candidate
            })
        })

        sendData({
            type: "join_call"
        })

    }, (error) => {
        console.error("Could not access camera/microphone:", error)
        alert("Could not access camera/microphone: " + error)
    })
}

let isAudio = true
function muteAudio() {
    isAudio = !isAudio
    if (localStream == null) {
        console.warn("Local stream is not ready")
        return
    }

    const audioTracks = localStream.getAudioTracks()
    if (audioTracks.length === 0) {
        console.warn("No audio track available")
        return
    }

    audioTracks[0].enabled = isAudio
}

let isVideo = true
function muteVideo() {
    isVideo = !isVideo
    if (localStream == null) {
        console.warn("Local stream is not ready")
        return
    }

    const videoTracks = localStream.getVideoTracks()
    if (videoTracks.length === 0) {
        console.warn("No video track available")
        return
    }

    videoTracks[0].enabled = isVideo
}