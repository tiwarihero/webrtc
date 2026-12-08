import { useEffect, useRef, useState } from "react";
import { socket } from "../services/socket";

const ICE_CONFIG = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

export default function VideoRoom({ session, onLeave }) {
  const { name, role, roomId } = session;

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const localStreamRef = useRef(null);
  const peerRef = useRef(null);
  const pendingCandidatesRef = useRef([]);

  const [status, setStatus] = useState("Initializing camera...");
  const [remoteLabel, setRemoteLabel] = useState("Waiting for peer...");
  const [isMicOn, setIsMicOn] = useState(true);
  const [isCamOn, setIsCamOn] = useState(true);
  const [isSharingScreen, setIsSharingScreen] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const createPeerConnection = () => {
      if (peerRef.current) peerRef.current.close();

      const pc = new RTCPeerConnection(ICE_CONFIG);
      pendingCandidatesRef.current = [];

      // Attach local camera & microphone tracks
      localStreamRef.current?.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current);
      });

      // Receive remote stream
      pc.ontrack = (event) => {
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = event.streams[0];
        }
      };

      // Send ICE candidates via signaling server
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit("ice-candidate", { roomId, candidate: event.candidate });
        }
      };

      // Track connection state
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") setStatus("Connected");
        else if (pc.connectionState === "connecting") setStatus("Connecting...");
        else if (
          pc.connectionState === "disconnected" ||
          pc.connectionState === "failed"
        ) {
          setStatus("Connection lost");
        }
      };

      peerRef.current = pc;
      return pc;
    };

    const flushPendingCandidates = async () => {
      for (const candidate of pendingCandidatesRef.current) {
        await peerRef.current.addIceCandidate(new RTCIceCandidate(candidate));
      }
      pendingCandidatesRef.current = [];
    };

    // Socket event handlers
    const onRoomFull = () => {
      alert("This room already has 2 participants.");
      onLeave();
    };

    const onRoomJoined = ({ existingPeer }) => {
      if (existingPeer) {
        setRemoteLabel(`${existingPeer.name} (${existingPeer.role})`);
        setStatus("Connecting...");
      } else {
        setRemoteLabel("Waiting for peer...");
        setStatus("Waiting in room...");
      }
    };

    const onPeerJoined = async ({ peer }) => {
      setRemoteLabel(`${peer.name} (${peer.role})`);
      setStatus("Connecting...");

      const pc = createPeerConnection();
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit("offer", { roomId, offer });
    };

    const onOffer = async ({ offer }) => {
      const pc = createPeerConnection();
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      await flushPendingCandidates();

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit("answer", { roomId, answer });
    };

    const onAnswer = async ({ answer }) => {
      if (!peerRef.current) return;
      await peerRef.current.setRemoteDescription(
        new RTCSessionDescription(answer)
      );
      await flushPendingCandidates();
    };

    const onIceCandidate = async ({ candidate }) => {
      if (!peerRef.current || !peerRef.current.remoteDescription) {
        pendingCandidatesRef.current.push(candidate);
        return;
      }
      try {
        await peerRef.current.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.error("ICE error:", err);
      }
    };

    const onPeerLeft = () => {
      setStatus("Peer left the call");
      setRemoteLabel("Disconnected");
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
      if (peerRef.current) {
        peerRef.current.close();
        peerRef.current = null;
      }
    };

    async function initCall() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });

        if (!isMounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }

        // Register listeners before connecting/joining
        socket.on("room-full", onRoomFull);
        socket.on("room-joined", onRoomJoined);
        socket.on("peer-joined", onPeerJoined);
        socket.on("offer", onOffer);
        socket.on("answer", onAnswer);
        socket.on("ice-candidate", onIceCandidate);
        socket.on("peer-left", onPeerLeft);

        socket.connect();
        socket.emit("join-room", { roomId, name, role });
      } catch (err) {
        console.error("Media error:", err);
        setStatus("Camera/Microphone permission denied.");
      }
    }

    initCall();

    return () => {
      isMounted = false;
      socket.emit("leave-room", { roomId });
      socket.off("room-full", onRoomFull);
      socket.off("room-joined", onRoomJoined);
      socket.off("peer-joined", onPeerJoined);
      socket.off("offer", onOffer);
      socket.off("answer", onAnswer);
      socket.off("ice-candidate", onIceCandidate);
      socket.off("peer-left", onPeerLeft);
      socket.disconnect();

      if (peerRef.current) {
        peerRef.current.close();
        peerRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
        localStreamRef.current = null;
      }
    };
  }, [roomId, name, role, onLeave]);

  const toggleMic = () => {
    const audioTrack = localStreamRef.current?.getAudioTracks()[0];
    if (!audioTrack) return;
    audioTrack.enabled = !audioTrack.enabled;
    setIsMicOn(audioTrack.enabled);
  };

  const toggleCam = () => {
    const videoTrack = localStreamRef.current?.getVideoTracks()[0];
    if (!videoTrack) return;
    videoTrack.enabled = !videoTrack.enabled;
    setIsCamOn(videoTrack.enabled);
  };

  const restoreCameraTrack = async () => {
    const camTrack = localStreamRef.current?.getVideoTracks()[0];
    const sender = peerRef.current
      ?.getSenders()
      .find((s) => s.track?.kind === "video");
    if (sender && camTrack) await sender.replaceTrack(camTrack);
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
    setIsSharingScreen(false);
  };

  const toggleScreenShare = async () => {
    if (!peerRef.current) return;

    if (!isSharingScreen) {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
        });
        const screenTrack = screenStream.getVideoTracks()[0];
        const sender = peerRef.current
          .getSenders()
          .find((s) => s.track?.kind === "video");

        if (sender) await sender.replaceTrack(screenTrack);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = screenStream;
        }
        setIsSharingScreen(true);

        screenTrack.onended = () => restoreCameraTrack();
      } catch (err) {
        console.error("Screen share canceled:", err);
      }
    } else {
      restoreCameraTrack();
    }
  };

  return (
    <section className="call-room">
      <header className="call-header">
        <div>
          <strong>Room:</strong> {roomId}
        </div>
        <span className="badge">{status}</span>
      </header>

      <div className="video-grid">
        <div className="video-box">
          <video ref={localVideoRef} autoPlay playsInline muted />
          <span className="label">
            {name} ({role}) - You
          </span>
        </div>

        <div className="video-box">
          <video ref={remoteVideoRef} autoPlay playsInline />
          <span className="label">{remoteLabel}</span>
        </div>
      </div>

      <footer className="controls">
        <button
          onClick={toggleMic}
          className={`btn-control ${!isMicOn ? "off" : ""}`}
        >
          {isMicOn ? "Mute Mic" : "Unmute Mic"}
        </button>

        <button
          onClick={toggleCam}
          className={`btn-control ${!isCamOn ? "off" : ""}`}
        >
          {isCamOn ? "Camera Off" : "Camera On"}
        </button>

        <button onClick={toggleScreenShare} className="btn-control">
          {isSharingScreen ? "Stop Sharing" : "Share Screen"}
        </button>

        <button onClick={onLeave} className="btn-danger">
          End Call
        </button>
      </footer>
    </section>
  );
}