import { useRef, useCallback, useEffect } from 'react';

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

const SPEAKING_THRESHOLD = 18;   // volume level 0-255 to count as speaking
const SPEAKING_DEBOUNCE  = 300;  // ms of silence before marking as stopped

export function useVoice(socket, currentUser, onSpeakingChange) {
  const peers            = useRef({});
  const audioEls         = useRef({});
  const localStream      = useRef(null);
  const currentChannelKey = useRef(null);
  const muted            = useRef(false);

  // Audio analysis
  const audioCtx         = useRef(null);
  const analyser         = useRef(null);
  const animFrame        = useRef(null);
  const speaking         = useRef(false);
  const silenceTimer     = useRef(null);

  // ── Mic volume analyser ──
  const startAnalyser = (stream) => {
    if (analyser.current) return;
    audioCtx.current = new AudioContext();
    const src = audioCtx.current.createMediaStreamSource(stream);
    const an = audioCtx.current.createAnalyser();
    an.fftSize = 512;
    src.connect(an);
    analyser.current = an;

    const data = new Uint8Array(an.frequencyBinCount);

    const tick = () => {
      animFrame.current = requestAnimationFrame(tick);
      if (muted.current) {
        if (speaking.current) { speaking.current = false; onSpeakingChange?.(false); }
        return;
      }
      an.getByteFrequencyData(data);
      const avg = data.reduce((a, b) => a + b, 0) / data.length;

      if (avg > SPEAKING_THRESHOLD) {
        clearTimeout(silenceTimer.current);
        if (!speaking.current) { speaking.current = true; onSpeakingChange?.(true); }
      } else if (speaking.current) {
        clearTimeout(silenceTimer.current);
        silenceTimer.current = setTimeout(() => {
          speaking.current = false;
          onSpeakingChange?.(false);
        }, SPEAKING_DEBOUNCE);
      }
    };
    tick();
  };

  const stopAnalyser = () => {
    cancelAnimationFrame(animFrame.current);
    clearTimeout(silenceTimer.current);
    analyser.current = null;
    if (audioCtx.current) { audioCtx.current.close(); audioCtx.current = null; }
    if (speaking.current) { speaking.current = false; onSpeakingChange?.(false); }
  };

  const getLocalStream = async () => {
    if (!localStream.current) {
      localStream.current = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    }
    return localStream.current;
  };

  const stopLocalStream = () => {
    stopAnalyser();
    if (localStream.current) {
      localStream.current.getTracks().forEach(t => t.stop());
      localStream.current = null;
    }
    muted.current = false;
  };

  const removePeer = useCallback((socketId) => {
    const pc = peers.current[socketId];
    if (pc) { pc.close(); delete peers.current[socketId]; }
    const audio = audioEls.current[socketId];
    if (audio) { audio.srcObject = null; delete audioEls.current[socketId]; }
  }, []);

  const createPeer = useCallback((socketId) => {
    if (peers.current[socketId]) peers.current[socketId].close();
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

    pc.onicecandidate = (e) => {
      if (e.candidate) socket.emit('voice-ice', { to: socketId, candidate: e.candidate });
    };

    pc.ontrack = (e) => {
      let audio = audioEls.current[socketId];
      if (!audio) { audio = new Audio(); audio.autoplay = true; audioEls.current[socketId] = audio; }
      audio.srcObject = e.streams[0];
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') removePeer(socketId);
    };

    peers.current[socketId] = pc;
    return pc;
  }, [socket, removePeer]);

  const addLocalTracks = (pc, stream) => {
    stream.getTracks().forEach(track => pc.addTrack(track, stream));
  };

  const joinVoice = useCallback(async (serverId, channelId) => {
    try {
      const stream = await getLocalStream();
      startAnalyser(stream);
      currentChannelKey.current = `${serverId}-${channelId}`;
      socket.emit('join-voice', { serverId, channelId });
    } catch (err) {
      console.error('Microphone access denied:', err);
      throw err;
    }
  }, [socket]);

  const leaveVoice = useCallback((serverId, channelId) => {
    Object.keys(peers.current).forEach(removePeer);
    stopLocalStream();
    currentChannelKey.current = null;
    socket.emit('leave-voice', { serverId, channelId });
  }, [socket, removePeer]);

  const toggleMute = useCallback(() => {
    if (!localStream.current) return false;
    const track = localStream.current.getAudioTracks()[0];
    if (!track) return false;
    muted.current = !muted.current;
    track.enabled = !muted.current;
    // If muting, immediately mark as not speaking
    if (muted.current && speaking.current) {
      clearTimeout(silenceTimer.current);
      speaking.current = false;
      onSpeakingChange?.(false);
    }
    return muted.current;
  }, [onSpeakingChange]);

  const isMuted = useCallback(() => muted.current, []);

  const handleVoiceRoomState = useCallback(async (members) => {
    const stream = await getLocalStream();
    for (const member of members) {
      const pc = createPeer(member.socketId);
      addLocalTracks(pc, stream);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('voice-offer', { to: member.socketId, offer });
    }
  }, [createPeer, socket]);

  const handleVoiceUserJoined = useCallback(async ({ socketId, userId }) => {
    if (!currentChannelKey.current || !localStream.current) return;
    if (userId === currentUser?.id) return;
    const stream = localStream.current;
    const pc = createPeer(socketId);
    addLocalTracks(pc, stream);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit('voice-offer', { to: socketId, offer });
  }, [createPeer, socket, currentUser]);

  const handleOffer = useCallback(async ({ from, offer }) => {
    if (!localStream.current) {
      try { await getLocalStream(); } catch { return; }
    }
    const stream = localStream.current;
    const pc = createPeer(from);
    addLocalTracks(pc, stream);
    await pc.setRemoteDescription(offer);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    socket.emit('voice-answer', { to: from, answer });
  }, [createPeer, socket]);

  const handleAnswer = useCallback(async ({ from, answer }) => {
    const pc = peers.current[from];
    if (pc && pc.signalingState !== 'stable') await pc.setRemoteDescription(answer);
  }, []);

  const handleIce = useCallback(async ({ from, candidate }) => {
    const pc = peers.current[from];
    if (pc) { try { await pc.addIceCandidate(candidate); } catch {} }
  }, []);

  const handleVoiceUserLeft = useCallback(({ socketId }) => {
    removePeer(socketId);
  }, [removePeer]);

  useEffect(() => {
    return () => {
      Object.keys(peers.current).forEach(removePeer);
      stopLocalStream();
    };
  }, [removePeer]);

  return {
    joinVoice, leaveVoice, toggleMute, isMuted,
    handleVoiceRoomState, handleVoiceUserJoined,
    handleOffer, handleAnswer, handleIce, handleVoiceUserLeft,
    isInVoice: () => currentChannelKey.current !== null,
    currentChannelKey,
  };
}
