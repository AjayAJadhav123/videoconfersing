import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import Peer from 'simple-peer';
import { useAuth } from '../contexts/AuthContext';
import { SOCKET_URL } from '../environment';
import styles from '../styles/videoComponent.module.css';

const VideoMeet = () => {
  const { meetingId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [peers, setPeers] = useState([]);
  const [userVideoAudio, setUserVideoAudio] = useState({
    video: true,
    audio: true,
  });
  const [showChat, setShowChat] = useState(false);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const [screenShare, setScreenShare] = useState(false);

  const socketRef = useRef();
  const userVideoRef = useRef();
  const peersRef = useRef([]);
  const userStreamRef = useRef();
  const screenTrackRef = useRef();

  useEffect(() => {
    // Initialize socket connection
    socketRef.current = io(SOCKET_URL, {
      transports: ['websocket'],
    });

    // Get user media
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: true })
      .then((stream) => {
        userStreamRef.current = stream;
        if (userVideoRef.current) {
          userVideoRef.current.srcObject = stream;
        }

        // Join the call
        socketRef.current.emit('join-call', meetingId);

        // Handle user joined
        socketRef.current.on('user-joined', (socketId, participants) => {
          const peerData = createPeer(socketId, socketRef.current.id, stream);
          
          peersRef.current.push({
            peerID: socketId,
            peer: peerData,
          });

          setPeers((users) => [...users, { peerID: socketId, peer: peerData }]);
        });

        // Handle receiving signal
        socketRef.current.on('signal', (incomingSignal, callerID) => {
          const item = peersRef.current.find((p) => p.peerID === callerID);
          if (item) {
            item.peer.signal(incomingSignal);
          } else {
            const peer = addPeer(incomingSignal, callerID, stream);
            peersRef.current.push({
              peerID: callerID,
              peer,
            });
            setPeers((users) => [...users, { peerID: callerID, peer }]);
          }
        });

        // Handle user left
        socketRef.current.on('user-left', (socketId) => {
          const peerObj = peersRef.current.find((p) => p.peerID === socketId);
          if (peerObj) {
            peerObj.peer.destroy();
          }
          const peers = peersRef.current.filter((p) => p.peerID !== socketId);
          peersRef.current = peers;
          setPeers(peers);
        });

        // Handle chat messages
        socketRef.current.on('chat-message', (data, sender, socketIdSender) => {
          setMessages((prevMessages) => [
            ...prevMessages,
            { data, sender, isSelf: socketIdSender === socketRef.current.id },
          ]);
        });
      })
      .catch((error) => {
        console.error('Error accessing media devices:', error);
        alert('Please allow camera and microphone access to join the meeting');
      });

    return () => {
      // Cleanup
      if (userStreamRef.current) {
        userStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
      peersRef.current.forEach((peerObj) => {
        peerObj.peer.destroy();
      });
    };
  }, [meetingId]);

  const createPeer = (userToSignal, callerID, stream) => {
    const peer = new Peer({
      initiator: true,
      trickle: false,
      stream,
    });

    peer.on('signal', (signal) => {
      socketRef.current.emit('signal', userToSignal, signal);
    });

    return peer;
  };

  const addPeer = (incomingSignal, callerID, stream) => {
    const peer = new Peer({
      initiator: false,
      trickle: false,
      stream,
    });

    peer.on('signal', (signal) => {
      socketRef.current.emit('signal', callerID, signal);
    });

    peer.signal(incomingSignal);

    return peer;
  };

  const toggleVideo = () => {
    if (userStreamRef.current) {
      const videoTrack = userStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setUserVideoAudio((prev) => ({ ...prev, video: videoTrack.enabled }));
      }
    }
  };

  const toggleAudio = () => {
    if (userStreamRef.current) {
      const audioTrack = userStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setUserVideoAudio((prev) => ({ ...prev, audio: audioTrack.enabled }));
      }
    }
  };

  const toggleScreenShare = async () => {
    if (!screenShare) {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
        });
        
        screenTrackRef.current = screenStream.getVideoTracks()[0];
        
        // Replace video track with screen share
        const videoTrack = userStreamRef.current.getVideoTracks()[0];
        userStreamRef.current.removeTrack(videoTrack);
        userStreamRef.current.addTrack(screenTrackRef.current);
        
        // Update peers
        peersRef.current.forEach(({ peer }) => {
          peer.replaceTrack(
            videoTrack,
            screenTrackRef.current,
            userStreamRef.current
          );
        });

        screenTrackRef.current.onended = () => {
          toggleScreenShare();
        };

        setScreenShare(true);
      } catch (error) {
        console.error('Error sharing screen:', error);
      }
    } else {
      // Stop screen share
      screenTrackRef.current.stop();
      
      const videoTrack = await navigator.mediaDevices
        .getUserMedia({ video: true })
        .then((stream) => stream.getVideoTracks()[0]);

      userStreamRef.current.removeTrack(screenTrackRef.current);
      userStreamRef.current.addTrack(videoTrack);

      // Update peers
      peersRef.current.forEach(({ peer }) => {
        peer.replaceTrack(
          screenTrackRef.current,
          videoTrack,
          userStreamRef.current
        );
      });

      setScreenShare(false);
    }
  };

  const sendMessage = (e) => {
    e.preventDefault();
    if (message.trim() && socketRef.current) {
      socketRef.current.emit('chat-message', message, user?.username || 'Anonymous');
      setMessage('');
    }
  };

  const leaveMeeting = () => {
    if (userStreamRef.current) {
      userStreamRef.current.getTracks().forEach((track) => track.stop());
    }
    navigate('/home');
  };

  const copyMeetingLink = () => {
    const link = window.location.href;
    navigator.clipboard.writeText(link);
    alert('Meeting link copied to clipboard!');
  };

  return (
    <div className={styles.videoContainer}>
      <div className={styles.header}>
        <div className={styles.meetingInfo}>
          <h2>Meeting: {meetingId}</h2>
          <button className={styles.copyBtn} onClick={copyMeetingLink}>
            📋 Copy Link
          </button>
        </div>
        <button className={styles.leaveBtn} onClick={leaveMeeting}>
          Leave Meeting
        </button>
      </div>

      <div className={styles.videosContainer}>
        <div className={styles.videoGrid}>
          {/* User's own video */}
          <div className={styles.videoWrapper}>
            <video
              ref={userVideoRef}
              autoPlay
              playsInline
              muted
              className={styles.video}
            />
            <div className={styles.videoLabel}>
              You {!userVideoAudio.video && '(Camera Off)'}
            </div>
          </div>

          {/* Other participants' videos */}
          {peers.map((peer) => (
            <Video key={peer.peerID} peer={peer.peer} />
          ))}
        </div>

        {showChat && (
          <div className={styles.chatPanel}>
            <div className={styles.chatHeader}>
              <h3>Chat</h3>
              <button onClick={() => setShowChat(false)}>✕</button>
            </div>
            <div className={styles.chatMessages}>
              {messages.map((msg, index) => (
                <div
                  key={index}
                  className={`${styles.message} ${
                    msg.isSelf ? styles.selfMessage : ''
                  }`}
                >
                  <strong>{msg.sender}:</strong> {msg.data}
                </div>
              ))}
            </div>
            <form onSubmit={sendMessage} className={styles.chatInput}>
              <input
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Type a message..."
              />
              <button type="submit">Send</button>
            </form>
          </div>
        )}
      </div>

      <div className={styles.controls}>
        <button
          className={`${styles.controlBtn} ${!userVideoAudio.audio ? styles.off : ''}`}
          onClick={toggleAudio}
          title={userVideoAudio.audio ? 'Mute' : 'Unmute'}
        >
          {userVideoAudio.audio ? '🎤' : '🎤 OFF'}
        </button>
        <button
          className={`${styles.controlBtn} ${!userVideoAudio.video ? styles.off : ''}`}
          onClick={toggleVideo}
          title={userVideoAudio.video ? 'Stop Video' : 'Start Video'}
        >
          {userVideoAudio.video ? '📹' : '📹 OFF'}
        </button>
        <button
          className={`${styles.controlBtn} ${screenShare ? styles.active : ''}`}
          onClick={toggleScreenShare}
          title="Share Screen"
        >
          🖥️ {screenShare ? 'Stop Share' : 'Share'}
        </button>
        <button
          className={styles.controlBtn}
          onClick={() => setShowChat(!showChat)}
          title="Toggle Chat"
        >
          💬 Chat
        </button>
      </div>
    </div>
  );
};

const Video = ({ peer }) => {
  const ref = useRef();

  useEffect(() => {
    peer.on('stream', (stream) => {
      if (ref.current) {
        ref.current.srcObject = stream;
      }
    });
  }, [peer]);

  return (
    <div className={styles.videoWrapper}>
      <video ref={ref} autoPlay playsInline className={styles.video} />
    </div>
  );
};

export default VideoMeet;
