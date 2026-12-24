import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import Peer from 'simple-peer';
import { useAuth } from '../contexts/AuthContext';
import { SOCKET_URL, API_ENDPOINTS } from '../environment';
import ErrorMessage from '../components/ErrorMessage';
import TranscriptPanel from '../components/TranscriptPanel';
import styles from '../styles/videoComponent.module.css';

// STUN and TURN servers for NAT traversal
const getICEServers = () => {
  const servers = {
    iceServers: [
      // STUN servers (always included)
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ],
    iceCandidatePoolSize: 10, // Improves connection speed
  };

  // Add TURN server if configured (improves connectivity for 8-10% of users)
  const turnUrl = process.env.REACT_APP_TURN_SERVER_URL;
  const turnUsername = process.env.REACT_APP_TURN_USERNAME;
  const turnCredential = process.env.REACT_APP_TURN_CREDENTIAL;

  if (turnUrl && turnUsername && turnCredential) {
    servers.iceServers.push({
      urls: turnUrl,
      username: turnUsername,
      credential: turnCredential
    });
    console.log('✓ TURN server configured for improved connectivity');
  } else {
    console.log('Using STUN only (90-92% connectivity expected)');
  }

  return servers;
};

const ICE_SERVERS = getICEServers();

const VideoMeet = () => {
  const { meetingId } = useParams();
  const navigate = useNavigate();
  const { user, token } = useAuth();

  const [peers, setPeers] = useState([]);
  const [userVideoAudio, setUserVideoAudio] = useState({
    video: true,
    audio: true,
  });
  const [showChat, setShowChat] = useState(false);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const [screenShare, setScreenShare] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('connecting'); // connecting, connected, failed
  const [error, setError] = useState('');
  
  // Transcription state
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcriptSegments, setTranscriptSegments] = useState([]);
  const [showTranscriptPanel, setShowTranscriptPanel] = useState(false);
  const [transcriptError, setTranscriptError] = useState('');
  const recognitionRef = useRef(null);
  const interimTranscriptRef = useRef('');
  const lastTranscriptTimeRef = useRef(Date.now());

  const socketRef = useRef();
  const userVideoRef = useRef();
  const peersRef = useRef([]);
  const userStreamRef = useRef();
  const screenTrackRef = useRef();
  const originalVideoTrackRef = useRef();
  const hasJoinedRef = useRef(false); // Persist join state across renders

  useEffect(() => {
    if (!meetingId) {
      setError('Invalid meeting ID');
      setConnectionStatus('failed');
      return;
    }

    // Reset join flag for new meeting
    hasJoinedRef.current = false;

    // Check if user has valid token
    if (!token) {
      setError('Authentication required. Please login to join meetings.');
      setConnectionStatus('failed');
      navigate('/authentication');
      return;
    }

    // Initialize socket connection with JWT authentication
    socketRef.current = io(SOCKET_URL, {
      transports: ['polling'], // Use polling only to avoid WebSocket issues in development
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 5,
      timeout: 10000,
      withCredentials: true,
      forceNew: true,
      upgrade: false, // Disable automatic upgrade to WebSocket
      auth: {
        token: token // Send JWT token for authentication
      }
    });

    const handleConnect = () => {
      console.log('✓ Socket connected:', socketRef.current.id);
      console.log('Transport:', socketRef.current.io.engine.transport.name);
      setConnectionStatus('connected');
      setError('');
    };

    const handleConnectError = (err) => {
      console.error('Socket connection error:', err);
      setConnectionStatus('failed');
      
      // Check if error is authentication-related
      if (err.message && err.message.includes('Authentication error')) {
        setError('Authentication failed. Please login again.');
        setTimeout(() => navigate('/authentication'), 2000);
      } else {
        setError('Failed to connect to server. Please check that the backend server is running on port 8080.');
      }
    };

    const handleDisconnect = (reason) => {
      console.log('Socket disconnected:', reason);
      if (reason === 'io server disconnect') {
        // Server disconnected, try to reconnect
        socketRef.current.connect();
      }
    };

    const handleReconnect = (attemptNumber) => {
      console.log('Socket reconnected after', attemptNumber, 'attempts');
      setConnectionStatus('connected');
      setError('');
      // Rejoin the call after reconnection
      if (userStreamRef.current && !hasJoinedRef.current) {
        hasJoinedRef.current = true;
        socketRef.current.emit('join-call', meetingId);
      }
    };

    const handleReconnectFailed = () => {
      console.error('Socket reconnection failed');
      setConnectionStatus('failed');
      setError('Could not reconnect to server. Please refresh the page.');
    };

    socketRef.current.on('connect', handleConnect);
    socketRef.current.on('connect_error', handleConnectError);
    socketRef.current.on('disconnect', handleDisconnect);
    socketRef.current.on('reconnect', handleReconnect);
    socketRef.current.on('reconnect_failed', handleReconnectFailed);

    // Get user media with better error handling
    const getUserMediaWithFallback = async () => {
      const constraints = { 
        video: { 
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }, 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        } 
      };

      try {
        // Try with ideal constraints first
        return await navigator.mediaDevices.getUserMedia(constraints);
      } catch (error) {
        console.warn('Failed with ideal constraints, trying fallback:', error.message);
        
        // Fallback: Try with lower video quality
        try {
          return await navigator.mediaDevices.getUserMedia({
            video: { 
              width: { ideal: 640 },
              height: { ideal: 480 }
            },
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true
            }
          });
        } catch (fallbackError) {
          console.warn('Failed with fallback, trying audio only:', fallbackError.message);
          
          // Last resort: Audio only
          try {
            return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          } catch (audioError) {
            throw audioError; // Let outer catch handle it
          }
        }
      }
    };

    getUserMediaWithFallback()
      .then((stream) => {
        userStreamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0];
        
        if (videoTrack) {
          originalVideoTrackRef.current = videoTrack;
          setUserVideoAudio((prev) => ({ ...prev, video: true }));
        } else {
          setUserVideoAudio((prev) => ({ ...prev, video: false }));
          console.warn('⚠️ Running in audio-only mode (no video track available)');
        }
        
        if (userVideoRef.current) {
          userVideoRef.current.srcObject = stream;
        }

        // Wait for socket to be connected before joining
        const joinCall = () => {
          if (hasJoinedRef.current) {
            console.log('Already joined, skipping duplicate join');
            return;
          }

          if (socketRef.current && socketRef.current.connected) {
            console.log('Joining meeting:', meetingId);
            hasJoinedRef.current = true;
            socketRef.current.emit('join-call', meetingId);
          } else {
            // Wait a bit and try again
            setTimeout(joinCall, 500);
          }
        };
        
        joinCall();

        // Handle user joined
        const handleUserJoined = (socketId, participants) => {
          console.log('User joined:', socketId, 'Total participants:', participants.length);
          
          // CRITICAL: Don't create peer connection with yourself!
          if (socketId === socketRef.current.id) {
            console.log('Ignoring self join event');
            return;
          }
          
          // Check if peer already exists
          const existingPeer = peersRef.current.find((p) => p.peerID === socketId);
          if (existingPeer) {
            console.log('Peer already exists, skipping:', socketId);
            return;
          }

          const peerData = createPeer(socketId, socketRef.current.id, stream);
          
          peersRef.current.push({
            peerID: socketId,
            peer: peerData,
          });

          setPeers((users) => [...users, { peerID: socketId, peer: peerData }]);
        };

        // Define all event handler functions
        const handleSignal = (incomingSignal, callerID) => {
          console.log('Received signal from:', callerID, 'Signal type:', incomingSignal?.type);
          
          // Validate signal data
          if (!incomingSignal || typeof incomingSignal !== 'object') {
            console.error('Invalid signal data received:', incomingSignal);
            return;
          }

          if (!callerID) {
            console.error('No caller ID in signal');
            return;
          }
          
          const item = peersRef.current.find((p) => p.peerID === callerID);
          if (item) {
            try {
              item.peer.signal(incomingSignal);
            } catch (err) {
              console.error('Error signaling existing peer:', err);
              // Remove broken peer
              const updatedPeers = peersRef.current.filter((p) => p.peerID !== callerID);
              peersRef.current = updatedPeers;
              setPeers(updatedPeers);
            }
          } else {
            try {
              const peer = addPeer(incomingSignal, callerID, stream);
              peersRef.current.push({
                peerID: callerID,
                peer,
              });
              setPeers((users) => [...users, { peerID: callerID, peer }]);
            } catch (err) {
              console.error('Error creating peer:', err);
            }
          }
        };

        const handleUserLeft = (socketId) => {
          console.log('User left:', socketId);
          
          const peerObj = peersRef.current.find((p) => p.peerID === socketId);
          if (peerObj) {
            peerObj.peer.destroy();
          }
          const updatedPeers = peersRef.current.filter((p) => p.peerID !== socketId);
          peersRef.current = updatedPeers;
          setPeers(updatedPeers);
        };

        const handleChatMessage = (data, sender, socketIdSender) => {
          setMessages((prevMessages) => [
            ...prevMessages,
            { 
              data, 
              sender, 
              isSelf: socketIdSender === socketRef.current.id,
              timestamp: new Date().toISOString()
            },
          ]);
        };

        const handleExistingMessages = (existingMessages) => {
          if (existingMessages && existingMessages.length > 0) {
            setMessages(existingMessages.map(msg => ({
              data: msg.data,
              sender: msg.sender,
              isSelf: msg['socket-id-sender'] === socketRef.current.id,
              timestamp: msg.timestamp
            })));
          }
        };

        const handleSocketError = (errorMsg) => {
          console.error('Socket error:', errorMsg);
          setError(errorMsg.message || 'An error occurred');
        };

        // ==================== TRANSCRIPT EVENT HANDLERS ====================
        
        const handleTranscriptStarted = (data) => {
          console.log('✓ Transcript started:', data);
          setIsTranscribing(true);
          setShowTranscriptPanel(true);
          setTranscriptError('');
        };

        const handleTranscriptSegment = (data) => {
          console.log('📝 New transcript segment:', data.segment);
          if (data.segment) {
            setTranscriptSegments(prev => [...prev, data.segment]);
          }
        };

        const handleTranscriptStopped = (data) => {
          console.log('✓ Transcript stopped:', data);
          setIsTranscribing(false);
        };

        // Register all event listeners
        socketRef.current.on('user-joined', handleUserJoined);
        socketRef.current.on('signal', handleSignal);
        socketRef.current.on('user-left', handleUserLeft);
        socketRef.current.on('chat-message', handleChatMessage);
        socketRef.current.on('existing-messages', handleExistingMessages);
        socketRef.current.on('error', handleSocketError);
        socketRef.current.on('transcript-started', handleTranscriptStarted);
        socketRef.current.on('transcript-segment', handleTranscriptSegment);
        socketRef.current.on('transcript-stopped', handleTranscriptStopped);
      })
      .catch((error) => {
        console.error('Error accessing media devices:', error);
        setConnectionStatus('failed');
        
        let errorMessage = 'Please allow camera and microphone access to join the meeting.';
        if (error.name === 'NotAllowedError') {
          errorMessage = 'Camera and microphone access denied. Please grant permissions and reload.';
        } else if (error.name === 'NotFoundError') {
          errorMessage = 'No camera or microphone found. Please connect devices and reload.';
        } else if (error.name === 'NotReadableError') {
          errorMessage = 'Camera or microphone is already in use by another application.';
        }
        
        setError(errorMessage);
      });

    return () => {
      // Cleanup
      console.log('Cleaning up meeting...');
      
      // Stop transcription if active
      if (isTranscribing && recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (err) {
          console.error('Error stopping recognition:', err);
        }
      }
      
      if (userStreamRef.current) {
        userStreamRef.current.getTracks().forEach((track) => {
          track.stop();
          console.log('Stopped track:', track.kind);
        });
      }
      
      if (screenTrackRef.current) {
        screenTrackRef.current.stop();
      }
      
      if (socketRef.current) {
        // Remove all event listeners before disconnecting
        socketRef.current.off('connect');
        socketRef.current.off('connect_error');
        socketRef.current.off('disconnect');
        socketRef.current.off('reconnect');
        socketRef.current.off('reconnect_failed');
        socketRef.current.off('user-joined');
        socketRef.current.off('signal');
        socketRef.current.off('user-left');
        socketRef.current.off('chat-message');
        socketRef.current.off('existing-messages');
        socketRef.current.off('error');
        socketRef.current.off('transcript-started');
        socketRef.current.off('transcript-segment');
        socketRef.current.off('transcript-stopped');
        
        socketRef.current.disconnect();
      }
      
      peersRef.current.forEach((peerObj) => {
        peerObj.peer.destroy();
      });
      
      peersRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meetingId, token, navigate]);

  const createPeer = (userToSignal, callerID, stream) => {
    const peer = new Peer({
      initiator: true,
      trickle: false,
      stream,
      config: ICE_SERVERS,
    });

    peer.on('signal', (signal) => {
      console.log('Sending signal to:', userToSignal, 'Signal type:', signal?.type);
      socketRef.current.emit('signal', userToSignal, signal);
    });

    peer.on('error', (err) => {
      console.error('Peer error (initiator):', err);
      // Clean up broken peer
      const updatedPeers = peersRef.current.filter((p) => p.peerID !== userToSignal);
      peersRef.current = updatedPeers;
      setPeers(updatedPeers);
    });

    peer.on('close', () => {
      console.log('Peer connection closed (initiator)');
      // Clean up closed peer
      const updatedPeers = peersRef.current.filter((p) => p.peerID !== userToSignal);
      peersRef.current = updatedPeers;
      setPeers(updatedPeers);
    });

    // Monitor ICE connection state
    peer.on('iceStateChange', (state) => {
      console.log(`ICE state for ${userToSignal}: ${state}`);
      if (state === 'disconnected') {
        console.warn(`ICE disconnected for ${userToSignal}, attempting to reconnect...`);
        // Peer will attempt to reconnect automatically
      } else if (state === 'failed') {
        console.error(`ICE failed for ${userToSignal}, removing peer`);
        const updatedPeers = peersRef.current.filter((p) => p.peerID !== userToSignal);
        peersRef.current = updatedPeers;
        setPeers(updatedPeers);
      } else if (state === 'connected') {
        console.log(`✓ ICE connected for ${userToSignal}`);
      }
    });

    return peer;
  };

  const addPeer = (incomingSignal, callerID, stream) => {
    // Validate incoming signal
    if (!incomingSignal || typeof incomingSignal !== 'object') {
      console.error('Invalid signal data in addPeer:', incomingSignal);
      throw new Error('Invalid signal data');
    }

    const peer = new Peer({
      initiator: false,
      trickle: false,
      stream,
      config: ICE_SERVERS,
    });

    peer.on('signal', (signal) => {
      console.log('Sending signal to:', callerID, 'Signal type:', signal?.type);
      socketRef.current.emit('signal', callerID, signal);
    });

    peer.on('error', (err) => {
      console.error('Peer error (receiver):', err);
      // Clean up broken peer
      const updatedPeers = peersRef.current.filter((p) => p.peerID !== callerID);
      peersRef.current = updatedPeers;
      setPeers(updatedPeers);
    });

    peer.on('close', () => {
      console.log('Peer connection closed (receiver)');
      // Clean up closed peer
      const updatedPeers = peersRef.current.filter((p) => p.peerID !== callerID);
      peersRef.current = updatedPeers;
      setPeers(updatedPeers);
    });

    // Monitor ICE connection state
    peer.on('iceStateChange', (state) => {
      console.log(`ICE state for ${callerID}: ${state}`);
      if (state === 'disconnected') {
        console.warn(`ICE disconnected for ${callerID}, attempting to reconnect...`);
      } else if (state === 'failed') {
        console.error(`ICE failed for ${callerID}, removing peer`);
        const updatedPeers = peersRef.current.filter((p) => p.peerID !== callerID);
        peersRef.current = updatedPeers;
        setPeers(updatedPeers);
      } else if (state === 'connected') {
        console.log(`✓ ICE connected for ${callerID}`);
      }
    });

    try {
      peer.signal(incomingSignal);
      console.log('Successfully signaled peer:', callerID);
    } catch (err) {
      console.error('Error signaling peer in addPeer:', err);
      peer.destroy();
      throw err;
    }

    return peer;
  };

  const toggleVideo = () => {
    if (userStreamRef.current) {
      const videoTrack = userStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setUserVideoAudio((prev) => ({ ...prev, video: videoTrack.enabled }));
        console.log('Video toggled:', videoTrack.enabled);
      }
    }
  };

  const toggleAudio = () => {
    if (userStreamRef.current) {
      const audioTrack = userStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setUserVideoAudio((prev) => ({ ...prev, audio: audioTrack.enabled }));
        console.log('Audio toggled:', audioTrack.enabled);
      }
    }
  };

  const toggleScreenShare = async () => {
    // Prevent duplicate screen share attempts
    if (screenShare) {
      await stopScreenShare();
      return;
    }

    try {
      // Store original video track before screen share
      const originalVideoTrack = userStreamRef.current?.getVideoTracks()[0];
      if (!originalVideoTrack) {
        setError('No video track available. Please enable your camera first.');
        return;
      }
      
      // Check if already screen sharing (prevent race condition in multiple tabs)
      if (screenTrackRef.current) {
        console.warn('Screen sharing already in progress');
        return;
      }
      
      originalVideoTrackRef.current = originalVideoTrack;
      
      // Request screen sharing with proper constraints
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          cursor: 'always',
          displaySurface: 'monitor'
        },
        audio: false
      });
      
      const screenTrack = screenStream.getVideoTracks()[0];
      if (!screenTrack) {
        throw new Error('No screen track obtained');
      }
      
      screenTrackRef.current = screenTrack;
      
      // Handle screen share stop (user clicks "Stop Sharing" button in browser)
      screenTrack.onended = () => {
        console.log('Screen share ended by user (browser button)');
        stopScreenShare();
      };
      
      // Replace video track in stream - remove all existing video tracks first
      const existingVideoTracks = userStreamRef.current.getVideoTracks();
      existingVideoTracks.forEach(track => {
        userStreamRef.current.removeTrack(track);
      });
      userStreamRef.current.addTrack(screenTrack);
      
      // Update local video display immediately
      if (userVideoRef.current) {
        userVideoRef.current.srcObject = userStreamRef.current;
      }
      
      // Update all peers with new screen track synchronously
      const updatePromises = peersRef.current.map(async ({ peer, peerID }) => {
        try {
          const sender = peer._pc?.getSenders()?.find(s => s.track?.kind === 'video');
          if (sender) {
            await sender.replaceTrack(screenTrack);
            console.log(`✓ Screen share track sent to peer: ${peerID}`);
          } else {
            console.warn(`No video sender found for peer: ${peerID}`);
          }
        } catch (err) {
          console.error(`Failed to update peer ${peerID}:`, err);
          // Don't throw - continue with other peers
        }
      });
      
      await Promise.all(updatePromises);

      setScreenShare(true);
      setError(''); // Clear any previous errors
      console.log('✓ Screen sharing started successfully');
      
    } catch (error) {
      console.error('Error starting screen share:', error);
      
      // Clean up on failure
      if (screenTrackRef.current) {
        screenTrackRef.current.stop();
        screenTrackRef.current = null;
      }
      
      // Restore original track if screen share failed
      if (originalVideoTrackRef.current && userStreamRef.current) {
        const currentVideoTracks = userStreamRef.current.getVideoTracks();
        currentVideoTracks.forEach(track => {
          userStreamRef.current.removeTrack(track);
        });
        userStreamRef.current.addTrack(originalVideoTrackRef.current);
        
        if (userVideoRef.current) {
          userVideoRef.current.srcObject = userStreamRef.current;
        }
        
        // Restore camera for all peers
        peersRef.current.forEach(({ peer, peerID }) => {
          const sender = peer._pc?.getSenders()?.find(s => s.track?.kind === 'video');
          if (sender) {
            sender.replaceTrack(originalVideoTrackRef.current).catch(err => {
              console.error(`Failed to restore camera for peer ${peerID}:`, err);
            });
          }
        });
      }
      
      // Set appropriate error message 
      if (error.name === 'NotAllowedError') {
        setError('Screen sharing permission denied');
      } else if (error.name === 'NotFoundError') {
        setError('No screen available to share');
      } else if (error.message === 'No screen track obtained') {
        setError('Failed to capture screen');
      } else {
        setError('Failed to start screen sharing. Please try again.');
      }
      
      setScreenShare(false);
    }
  };

  const stopScreenShare = async () => {
    try {
      // Stop the screen sharing track
      if (screenTrackRef.current) {
        screenTrackRef.current.stop();
        console.log('Screen track stopped');
      }
      
      // Get camera back - always request fresh stream for reliability
      let cameraTrack = null;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ 
          video: { 
            width: { ideal: 1280 },
            height: { ideal: 720 }
          } 
        });
        cameraTrack = stream.getVideoTracks()[0];
        console.log('✓ Fresh camera stream obtained');
      } catch (err) {
        console.warn('Failed to get fresh camera, trying original track:', err.message);
        
        // Try to use original track if it's still live
        if (originalVideoTrackRef.current && originalVideoTrackRef.current.readyState === 'live') {
          cameraTrack = originalVideoTrackRef.current;
          console.log('Using original camera track');
        } else {
          // Last resort: try basic video constraint
          try {
            const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true });
            cameraTrack = fallbackStream.getVideoTracks()[0];
            console.log('Using fallback camera stream');
          } catch (fallbackErr) {
            console.error('All camera restoration attempts failed:', fallbackErr);
            setError('Failed to restore camera. Please refresh the page.');
            setScreenShare(false);
            setUserVideoAudio((prev) => ({ ...prev, video: false }));
            return;
          }
        }
      }

      // Store the new camera track
      originalVideoTrackRef.current = cameraTrack;

      // Replace screen track with camera in the stream
      const currentVideoTracks = userStreamRef.current.getVideoTracks();
      currentVideoTracks.forEach(track => {
        userStreamRef.current.removeTrack(track);
      });
      userStreamRef.current.addTrack(cameraTrack);
      
      // Update local video display
      if (userVideoRef.current) {
        userVideoRef.current.srcObject = userStreamRef.current;
      }

      // Update all peers synchronously to avoid race conditions
      const updatePromises = peersRef.current.map(async ({ peer, peerID }) => {
        try {
          const sender = peer._pc?.getSenders()?.find(s => s.track?.kind === 'video');
          if (sender) {
            await sender.replaceTrack(cameraTrack);
            console.log(`✓ Camera track restored for peer: ${peerID}`);
          }
        } catch (err) {
          console.error(`Failed to restore camera for peer ${peerID}:`, err);
        }
      });

      await Promise.all(updatePromises);

      setScreenShare(false);
      setUserVideoAudio((prev) => ({ ...prev, video: true }));
      console.log('✓ Screen sharing stopped, camera fully restored');
    } catch (error) {
      console.error('Error in stopScreenShare:', error);
      setError('Error stopping screen share. Please try again.');
      setScreenShare(false);
    }
  };

  const sendMessage = (e) => {
    e.preventDefault();
    if (message.trim() && socketRef.current) {
      const username = user?.username || 'Anonymous';
      socketRef.current.emit('chat-message', message, username);
      setMessage('');
    }
  };

  const leaveMeeting = () => {
    console.log('Leaving meeting...');
    
    if (isTranscribing && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (err) {
        console.error('Error stopping recognition:', err);
      }
    }
    
    if (userStreamRef.current) {
      userStreamRef.current.getTracks().forEach((track) => track.stop());
    }
    
    if (screenTrackRef.current) {
      screenTrackRef.current.stop();
    }
    
    navigate('/home');
  };

  const copyMeetingLink = () => {
    const link = window.location.href;
    navigator.clipboard.writeText(link)
      .then(() => {
        setError('');
        // Show success briefly
        const tempMsg = 'Meeting link copied!';
        setError(tempMsg);
        setTimeout(() => setError(''), 2000);
      })
      .catch(() => {
        setError('Failed to copy link');
      });
  };

  // ==================== TRANSCRIPT CONTROL FUNCTIONS ====================
  
  const startTranscription = async () => {
    try {
      setTranscriptError('');
      
      // Check browser support
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        setTranscriptError('Speech recognition not supported in this browser. Please use Chrome, Edge, or Safari.');
        return;
      }

      // Start transcription on backend
      const response = await fetch(API_ENDPOINTS.START_TRANSCRIPTION, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          meetingCode: meetingId,
          language: 'en-US'
        })
      });

      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.message || 'Failed to start transcription');
      }

      console.log('✓ Backend transcription started:', data);

      // Initialize speech recognition
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        console.log('✓ Speech recognition started');
        setIsTranscribing(true);
        setShowTranscriptPanel(true);
        
        // Notify other participants
        socketRef.current.emit('transcript-started', meetingId);
      };

      recognition.onresult = async (event) => {
        const results = event.results;
        const lastResult = results[results.length - 1];
        
        if (lastResult.isFinal) {
          const transcript = lastResult[0].transcript.trim();
          const confidence = lastResult[0].confidence;
          
          if (transcript.length > 0) {
            console.log('📝 Final transcript:', transcript, 'Confidence:', confidence);
            
            // IMPORTANT: Check if transcription is still active
            // This prevents late speech recognition results (after stop) from being sent
            if (!isTranscribing) {
              console.log('⚠️ Ignoring segment after transcription stopped:', transcript);
              return;
            }
            
            const segment = {
              speaker: user?.username || 'You',
              speakerId: socketRef.current?.id || 'local',
              text: transcript,
              timestamp: new Date().toISOString(),
              confidence: confidence
            };

            // Send to backend
            try {
              const response = await fetch(API_ENDPOINTS.ADD_TRANSCRIPT_SEGMENT, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                  meetingCode: meetingId,
                  ...segment
                })
              });

              if (!response.ok) {
                console.error('Failed to save segment:', response.status, response.statusText);
              }

              // Broadcast to other participants via Socket.IO
              socketRef.current.emit('transcript-segment', meetingId, segment);
              
              // Add to local state
              setTranscriptSegments(prev => [...prev, segment]);
            } catch (err) {
              console.error('Error saving transcript segment:', err);
            }
            
            interimTranscriptRef.current = '';
            lastTranscriptTimeRef.current = Date.now();
          }
        } else {
          // Interim results (not saved, just for UI feedback if needed)
          const transcript = lastResult[0].transcript;
          interimTranscriptRef.current = transcript;
        }
      };

      recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        
        if (event.error === 'no-speech') {
          // Ignore no-speech errors (expected when user is not speaking)
          return;
        }
        
        if (event.error === 'not-allowed') {
          setTranscriptError('Microphone access denied. Please grant permission and try again.');
          setIsTranscribing(false);
          return;
        }
        
        if (event.error === 'network') {
          setTranscriptError('Network error. Transcription stopped.');
        } else {
          setTranscriptError(`Speech recognition error: ${event.error}`);
        }
      };

      recognition.onend = () => {
        console.log('Speech recognition ended');
        
        // Restart if still transcribing (unless user stopped it)
        if (isTranscribing && recognitionRef.current) {
          try {
            recognition.start();
          } catch (err) {
            console.error('Error restarting recognition:', err);
          }
        }
      };

      recognitionRef.current = recognition;
      recognition.start();

    } catch (error) {
      console.error('Error starting transcription:', error);
      setTranscriptError(error.message || 'Failed to start transcription');
      setIsTranscribing(false);
    }
  };

  const stopTranscription = async () => {
    try {
      setIsTranscribing(false);
      
      // Stop speech recognition - must happen BEFORE backend stop
      // to prevent late results from being sent
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();  // abort() stops and prevents late results
        } catch (err) {
          // Ignore abort errors
        }
        recognitionRef.current = null;
      }

      // Stop transcription on backend
      const response = await fetch(API_ENDPOINTS.STOP_TRANSCRIPTION, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          meetingCode: meetingId
        })
      });

      const data = await response.json();
      
      if (response.ok) {
        console.log('✓ Transcription stopped:', data);
        
        // Notify other participants
        socketRef.current.emit('transcript-stopped', meetingId);
      }

    } catch (error) {
      console.error('Error stopping transcription:', error);
      setTranscriptError('Failed to stop transcription');
    }
  };

  const toggleTranscriptPanel = () => {
    setShowTranscriptPanel(prev => !prev);
  };

  const handleDownloadTranscript = async () => {
    try {
      const response = await fetch(API_ENDPOINTS.DOWNLOAD_TRANSCRIPT(meetingId), {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        throw new Error('Failed to download transcript');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `transcript-${meetingId}.txt`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      
      console.log('✓ Transcript downloaded');
    } catch (error) {
      console.error('Error downloading transcript:', error);
      setTranscriptError('Failed to download transcript');
    }
  };


  if (connectionStatus === 'connecting') {
    return (
      <div className={styles.videoContainer}>
        <div className={styles.connectingContainer}>
          <div className={styles.spinner}></div>
          <h2>Connecting to meeting...</h2>
          <p>Meeting ID: {meetingId}</p>
        </div>
      </div>
    );
  }

  if (connectionStatus === 'failed' && error) {
    return (
      <div className={styles.videoContainer}>
        <div className={styles.errorContainer}>
          <h2>⚠️ Connection Failed</h2>
          <p>{error}</p>
          <div className={styles.errorDetails}>
            <h3>Troubleshooting Steps:</h3>
            <ul>
              <li>✓ Check that the backend server is running (should be on port 8080)</li>
              <li>✓ Check that you have granted camera and microphone permissions</li>
              <li>✓ Try refreshing the page</li>
              <li>✓ Check your browser console for more details (F12)</li>
              <li>✓ Ensure no firewall is blocking the connection</li>
            </ul>
          </div>
          <div className={styles.errorActions}>
            <button className={styles.btn} onClick={() => window.location.reload()}>
              Retry
            </button>
            <button className={styles.btn} onClick={() => navigate('/home')}>
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.videoContainer}>
      <div className={styles.header}>
        <div className={styles.meetingInfo}>
          <h2>Meeting: {meetingId}</h2>
          <span className={styles.participantCount}>
            👥 {peers.length + 1} participant{peers.length !== 0 ? 's' : ''}
          </span>
          <button className={styles.copyBtn} onClick={copyMeetingLink}>
            📋 Copy Link
          </button>
        </div>
        <button className={styles.leaveBtn} onClick={leaveMeeting}>
          Leave Meeting
        </button>
      </div>

      {error && error !== 'Meeting link copied!' && (
        <div className={styles.notificationBar}>
          <ErrorMessage message={error} type="error" onClose={() => setError('')} />
        </div>
      )}

      {error === 'Meeting link copied!' && (
        <div className={styles.notificationBar}>
          <ErrorMessage message={error} type="success" onClose={() => setError('')} />
        </div>
      )}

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
              <span className={styles.userName}>You ({user?.username || 'Guest'})</span>
              {!userVideoAudio.video && <span className={styles.statusBadge}>📷 Off</span>}
              {!userVideoAudio.audio && <span className={styles.statusBadge}>🔇 Muted</span>}
            </div>
          </div>

          {/* Other participants' videos */}
          {peers.map((peer, index) => (
            <Video key={peer.peerID} peer={peer.peer} peerID={peer.peerID} index={index} />
          ))}
        </div>

        {showChat && (
          <div className={styles.chatPanel}>
            <div className={styles.chatHeader}>
              <h3>Chat ({messages.length})</h3>
              <button onClick={() => setShowChat(false)} aria-label="Close chat">✕</button>
            </div>
            <div className={styles.chatMessages}>
              {messages.length === 0 ? (
                <div className={styles.emptyChatMessage}>
                  <p>No messages yet. Start the conversation!</p>
                </div>
              ) : (
                messages.map((msg, index) => (
                  <div
                    key={index}
                    className={`${styles.message} ${
                      msg.isSelf ? styles.selfMessage : ''
                    }`}
                  >
                    <strong>{msg.sender}:</strong> {msg.data}
                  </div>
                ))
              )}
            </div>
            <form onSubmit={sendMessage} className={styles.chatInput}>
              <input
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Type a message..."
                maxLength={500}
              />
              <button type="submit" disabled={!message.trim()}>Send</button>
            </form>
          </div>
        )}
      </div>

      <div className={styles.controls}>
        <button
          className={`${styles.controlBtn} ${!userVideoAudio.audio ? styles.off : ''}`}
          onClick={toggleAudio}
          title={userVideoAudio.audio ? 'Mute microphone' : 'Unmute microphone'}
          aria-label={userVideoAudio.audio ? 'Mute' : 'Unmute'}
        >
          <span className={styles.controlIcon}>{userVideoAudio.audio ? '🎤' : '🔇'}</span>
          <span className={styles.controlLabel}>{userVideoAudio.audio ? 'Mute' : 'Unmute'}</span>
        </button>
        
        <button
          className={`${styles.controlBtn} ${!userVideoAudio.video ? styles.off : ''}`}
          onClick={toggleVideo}
          title={userVideoAudio.video ? 'Turn off camera' : 'Turn on camera'}
          aria-label={userVideoAudio.video ? 'Stop Video' : 'Start Video'}
        >
          <span className={styles.controlIcon}>{userVideoAudio.video ? '📹' : '🚫'}</span>
          <span className={styles.controlLabel}>{userVideoAudio.video ? 'Stop Video' : 'Start Video'}</span>
        </button>
        
        <button
          className={`${styles.controlBtn} ${styles.endCall}`}
          onClick={leaveMeeting}
          title="Leave meeting"
          aria-label="End Call"
        >
          <span className={styles.controlIcon}>📞</span>
          <span className={styles.controlLabel}>End Call</span>
        </button>
        
        <button
          className={`${styles.controlBtn} ${screenShare ? styles.active : ''}`}
          onClick={toggleScreenShare}
          title={screenShare ? 'Stop screen sharing' : 'Share your screen'}
          aria-label="Share Screen"
        >
          <span className={styles.controlIcon}>🖥️</span>
          <span className={styles.controlLabel}>{screenShare ? 'Stop Share' : 'Share Screen'}</span>
        </button>
        
        <button
          className={`${styles.controlBtn} ${showChat ? styles.active : ''}`}
          onClick={() => setShowChat(!showChat)}
          title="Toggle chat panel"
          aria-label="Toggle Chat"
        >
          <span className={styles.controlIcon}>💬</span>
          <span className={styles.controlLabel}>Chat</span>
          {messages.length > 0 && !showChat && (
            <span className={styles.chatBadge}>{messages.length}</span>
          )}
        </button>
        
        <button
          className={`${styles.controlBtn} ${isTranscribing ? styles.active : ''} ${showTranscriptPanel ? styles.on : ''}`}
          onClick={isTranscribing ? stopTranscription : startTranscription}
          title={isTranscribing ? 'Stop transcription' : 'Start transcription'}
          aria-label={isTranscribing ? 'Stop Transcription' : 'Start Transcription'}
        >
          <span className={styles.controlIcon}>{isTranscribing ? '⏸️' : '📝'}</span>
          <span className={styles.controlLabel}>{isTranscribing ? 'Stop Transcript' : 'Transcript'}</span>
        </button>
        
        {transcriptSegments.length > 0 && (
          <button
            className={`${styles.controlBtn} ${showTranscriptPanel ? styles.active : ''}`}
            onClick={toggleTranscriptPanel}
            title="View transcript"
            aria-label="View Transcript"
          >
            <span className={styles.controlIcon}>📄</span>
            <span className={styles.controlLabel}>View Transcript</span>
            <span className={styles.chatBadge}>{transcriptSegments.length}</span>
          </button>
        )}
      </div>

      {/* Transcript Panel */}
      <TranscriptPanel
        segments={transcriptSegments}
        isOpen={showTranscriptPanel}
        onToggle={toggleTranscriptPanel}
        meetingCode={meetingId}
        onDownload={handleDownloadTranscript}
        isTranscribing={isTranscribing}
      />

      {transcriptError && (
        <div className={styles.transcriptError}>
          <ErrorMessage message={transcriptError} type="error" onClose={() => setTranscriptError('')} />
        </div>
      )}
    </div>
  );
};

const Video = ({ peer, peerID, index }) => {
  const ref = useRef();
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const videoElement = ref.current;
    
    peer.on('stream', (stream) => {
      console.log('Received stream from peer:', peerID);
      if (ref.current) {
        ref.current.srcObject = stream;
        setIsConnected(true);
      }
    });

    peer.on('close', () => {
      console.log('Peer connection closed:', peerID);
      setIsConnected(false);
    });

    peer.on('error', (err) => {
      console.error('Peer error:', peerID, err);
    });

    return () => {
      // Cleanup
      if (videoElement && videoElement.srcObject) {
        const tracks = videoElement.srcObject.getTracks();
        tracks.forEach(track => track.stop());
      }
    };
  }, [peer, peerID]);

  return (
    <div className={styles.videoWrapper}>
      <video ref={ref} autoPlay playsInline className={styles.video} />
      {!isConnected && (
        <div className={styles.connectingOverlay}>
          <div className={styles.spinner}></div>
          <span>Connecting...</span>
        </div>
      )}
      <div className={styles.videoLabel}>
        <span className={styles.userName}>Participant {index + 1}</span>
      </div>
    </div>
  );
};

export default VideoMeet;
