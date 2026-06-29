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
        case "answer":
            peerConn.setRemoteDescription(data.answer).catch((error) => {
                console.error("Failed to set remote description:", error)
            })
            break
        case "candidate":
            peerConn.addIceCandidate(data.candidate).catch((error) => {
                console.error("Failed to add ICE candidate:", error)
            })
    }
}

let username
function sendUsername() {

    username = document.getElementById("username-input").value
    sendData({
        type: "store_user"
    })
}

function sendData(data) {
    data.username = username
    webSocket.send(JSON.stringify(data))
}


let localStream
let peerConn
function startCall() {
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
                type: "store_candidate",
                candidate: e.candidate
            })
        })

        createAndSendOffer()
    }, (error) => {
        console.error("Could not access camera/microphone:", error)
        alert("Could not access camera/microphone: " + error)
    })
}

function createAndSendOffer() {
    peerConn.createOffer((offer) => {
        sendData({
            type: "store_offer",
            offer: offer
        })

        peerConn.setLocalDescription(offer).catch((error) => {
            console.error("Failed to set local description:", error)
        })
    }, (error) => {
        console.error("Failed to create offer:", error)
        alert("Failed to create offer: " + error)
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