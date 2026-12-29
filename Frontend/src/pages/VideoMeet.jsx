import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { io } from 'socket.io-client';
import Peer from 'simple-peer';
import i18n, { getSpeechRecognitionLocale } from '../i18n';
import { useAuth } from '../contexts/AuthContext';
import { SOCKET_URL, API_ENDPOINTS } from '../environment';
import ErrorMessage from '../components/ErrorMessage';
import TranscriptPanel from '../components/TranscriptPanel';
import LanguageSelector from '../components/LanguageSelector';
import { translateErrorMessage } from '../utils/errorTranslator';
import styles from '../styles/videoComponent.module.css';

// Default STUN baseline; TURN credentials are fetched dynamically from the authenticated backend endpoint
const DEFAULT_ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
  iceCandidatePoolSize: 10,
};

const REACTION_EMOJIS = ['👍', '❤️', '😂', '👏', '🎉', '🔥', '🙌', '😍', '😢', '💯', '🚀'];
const REACTION_DURATION_MS = 2600;
const REACTION_COOLDOWN_MS = 600;
const HAND_TOGGLE_DEBOUNCE_MS = 400;
const MAX_REACTIONS_PER_CARD = 5;

const getScreenShareCapability = () => {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const ua = nav?.userAgent || '';
  const platform = nav?.platform || '';
  const maxTouchPoints = nav?.maxTouchPoints || 0;

  const isIOS = /iPad|iPhone|iPod/i.test(ua) || (/Macintosh/i.test(platform || ua) && maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isMobile = isIOS || isAndroid || Boolean(nav?.userAgentData?.mobile);
  const isDesktop = !isMobile;

  const isSecure = typeof window === 'undefined' ? true : window.isSecureContext !== false;
  const hasDisplayMedia = Boolean(nav?.mediaDevices && typeof nav.mediaDevices.getDisplayMedia === 'function');

  const unsupportedKey = isIOS
    ? 'meeting:errors.screenShareUnsupportedIOS'
    : isAndroid
      ? 'meeting:errors.screenShareUnsupportedAndroid'
      : 'meeting:errors.screenShareUnsupported';

  if (!hasDisplayMedia) {
    return {
      supported: false,
      isIOS,
      isAndroid,
      isMobile,
      isDesktop,
      errorKey: !isSecure ? 'meeting:errors.screenShareInsecureContext' : unsupportedKey,
      unsupportedKey,
    };
  }

  return {
    supported: true,
    isIOS,
    isAndroid,
    isMobile,
    isDesktop,
    errorKey: '',
    unsupportedKey,
  };
};

const VideoMeet = () => {
  const { meetingId } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation(['meeting', 'chat', 'transcription', 'chatbot', 'errors', 'common', 'home']);
  const { user, token, validateMeetingAccess } = useAuth();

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
  const recognitionIsActiveRef = useRef(false); // FIX #2: Use ref for state checks in event handlers
  const interimTranscriptRef = useRef('');
  const lastTranscriptTimeRef = useRef(Date.now());

  const socketRef = useRef();
  const userVideoRef = useRef();
  const peersRef = useRef([]);
  const userStreamRef = useRef();
  const displayStreamRef = useRef(); // CRITICAL: Store display stream separately
  const screenTrackRef = useRef();
  const originalVideoTrackRef = useRef();
  const hasJoinedRef = useRef(false); // Persist join state across renders
  const isStoppingScreenShareRef = useRef(false); // Prevent race conditions
  const isStartingScreenShareRef = useRef(false); // Prevent duplicate getDisplayMedia calls
  const isMountedRef = useRef(true);
  const mediaErrorRef = useRef(false); // Preserve terminal getUserMedia errors against late socket connect
  const iceServersRef = useRef(DEFAULT_ICE_SERVERS);
  const accessGrantRef = useRef(null);
  const [isScreenShareLoading, setIsScreenShareLoading] = useState(false);
  const [screenShareWarning, setScreenShareWarning] = useState('');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [meetingPassword, setMeetingPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isVerifyingPassword, setIsVerifyingPassword] = useState(false);
  const [authRevision, setAuthRevision] = useState(0);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [raisedHandsMap, setRaisedHandsMap] = useState({});
  const [participantNames, setParticipantNames] = useState({});
  const [showParticipants, setShowParticipants] = useState(false);
  const [handNotification, setHandNotification] = useState('');
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [reactionsBySocket, setReactionsBySocket] = useState({});
  const [isMeetingHost, setIsMeetingHost] = useState(false);
  const [waitingHostOnline, setWaitingHostOnline] = useState(true);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [showWaitingPanel, setShowWaitingPanel] = useState(false);
  const [waitingNotif, setWaitingNotif] = useState(null);
  const [processingRequestIds, setProcessingRequestIds] = useState({});
  const reactionTimersRef = useRef(new Set());
  const handNotifTimerRef = useRef(null);
  const lastReactionSentRef = useRef(0);
  const lastHandToggleRef = useRef(0);
  const reactionPickerRef = useRef(null);
  const participantsPopoverRef = useRef(null);
  const waitingPanelRef = useRef(null);
  const decisionInFlightRef = useRef(new Set());
  const hasAdmittedRef = useRef(false);
  const mediaStartedRef = useRef(false);
  const mediaPromiseRef = useRef(null);
  const pendingSignalsRef = useRef([]);
  const pendingJoinsRef = useRef([]);
  const knownWaitingIdsRef = useRef(new Set());

  // Close reaction picker, participants popover, and waiting room panel on outside click or Escape
  useEffect(() => {
    if (!showReactionPicker && !showParticipants && !showWaitingPanel) return;
    const handleOutsideClick = (event) => {
      if (showReactionPicker && reactionPickerRef.current && !reactionPickerRef.current.contains(event.target)) {
        setShowReactionPicker(false);
      }
      if (showParticipants && participantsPopoverRef.current && !participantsPopoverRef.current.contains(event.target)) {
        setShowParticipants(false);
      }
      if (showWaitingPanel && waitingPanelRef.current && !waitingPanelRef.current.contains(event.target)) {
        setShowWaitingPanel(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setShowReactionPicker(false);
        setShowParticipants(false);
        setShowWaitingPanel(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showReactionPicker, showParticipants, showWaitingPanel]);

  // Always keep local preview attached to camera stream so sharing never mirrors inside local tile
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (connectionStatus === 'connected' && userVideoRef.current && userStreamRef.current) {
      if (userVideoRef.current.srcObject !== userStreamRef.current) {
        userVideoRef.current.srcObject = userStreamRef.current;
        userVideoRef.current.play?.().catch(() => {});
      }
    }
  }, [connectionStatus, screenShare]);

  useEffect(() => {
    let isEffectActive = true;
    if (!meetingId) {
      setError('meeting:errors.invalidMeetingId');
      setConnectionStatus('failed');
      return;
    }

    const normalizedMeetingId = meetingId.trim().toUpperCase();

    // Reset join and media error flags for new meeting attempt
    hasJoinedRef.current = false;
    hasAdmittedRef.current = false;
    mediaStartedRef.current = false;
    mediaPromiseRef.current = null;
    pendingSignalsRef.current = [];
    pendingJoinsRef.current = [];
    mediaErrorRef.current = false;
    decisionInFlightRef.current.clear();
    knownWaitingIdsRef.current.clear();
    setIsMeetingHost(false);
    setPendingRequests([]);
    setShowWaitingPanel(false);
    setWaitingNotif(null);
    setProcessingRequestIds({});
    setWaitingHostOnline(true);

    // Check if user has valid token
    if (!token) {
      setError('meeting:errors.authRequired');
      setConnectionStatus('failed');
      navigate('/authentication');
      return;
    }

    try {
      accessGrantRef.current = sessionStorage.getItem(`apna_meeting_grant_${normalizedMeetingId}`) || null;
    } catch {
      accessGrantRef.current = null;
    }

    const buildJoinPayload = () => (
      accessGrantRef.current
        ? { meetingCode: normalizedMeetingId, accessGrant: accessGrantRef.current }
        : normalizedMeetingId
    );

    const requestAbortController = new AbortController();
    const reactionTimers = reactionTimersRef.current;
    let iceTimeout = null;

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
        return await navigator.mediaDevices.getUserMedia(constraints);
      } catch (error) {
        console.warn('Failed with ideal constraints, trying fallback:', error.message);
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
          return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        }
      }
    };

    const initializeMeeting = async () => {
      let preflightIsHost = false;
      // Pre-flight check: verify existence & whether guest needs private meeting password BEFORE camera/Socket setup
      try {
        const infoRes = await fetch(`${API_ENDPOINTS.GET_MEETING_INFO}/${encodeURIComponent(normalizedMeetingId)}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: requestAbortController.signal,
        });

        if (!isEffectActive) return;

        if (infoRes.status === 404) {
          setError('errors:meetingNotFound');
          setConnectionStatus('failed');
          return;
        }
        if (infoRes.status === 401) {
          setError('errors:sessionExpired');
          setConnectionStatus('failed');
          return;
        }
        if (infoRes.ok) {
          const infoData = await infoRes.json();
          const infoMeeting = infoData?.meeting;
          preflightIsHost = Boolean(infoMeeting?.isHost);
          if (infoMeeting?.isPrivate && !infoMeeting?.isHost && !accessGrantRef.current) {
            setNeedsPassword(true);
            setConnectionStatus('password_required');
            return;
          }
        }
      } catch (infoErr) {
        if (!isEffectActive || infoErr?.name === 'AbortError') return;
        console.warn('Pre-flight meeting info check skipped:', infoErr.message);
      }

      if (!isEffectActive) return;

      // Fetch dynamic STUN/TURN configuration from authenticated backend without bundling credentials
      iceTimeout = setTimeout(() => requestAbortController.abort(), 3000);
      const iceConfigPromise = fetch(API_ENDPOINTS.GET_ICE_SERVERS, {
        headers: { Authorization: `Bearer ${token}` },
        signal: requestAbortController.signal,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.success && Array.isArray(data.iceServers) && data.iceServers.length > 0) {
            iceServersRef.current = {
              iceServers: data.iceServers,
              iceCandidatePoolSize: data.iceCandidatePoolSize || 10,
            };
            console.log(data.turnConfigured ? '✓ STUN + TURN servers loaded' : 'Using STUN only (no TURN configured)');
          }
        })
        .catch(() => {
          console.log('Using STUN baseline configuration');
        })
        .finally(() => {
          if (iceTimeout) clearTimeout(iceTimeout);
        });

      // Initialize socket connection with JWT authentication
      console.log('🔐 Initializing Socket.IO connection...');
      console.log('  Backend URL:', SOCKET_URL);
      
      socketRef.current = io(SOCKET_URL, {
        transports: ['polling', 'websocket'],
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionAttempts: 5,
        timeout: 10000,
        withCredentials: true,
        forceNew: true,
        upgrade: true,
        auth: {
          token: token
        }
      });

      const emitJoinCall = () => {
        if (!isEffectActive || !socketRef.current || !socketRef.current.connected) return;
        hasJoinedRef.current = true;
        socketRef.current.emit('join-call', buildJoinPayload());
      };

      const flushPendingWebRTC = () => {
        if (!isEffectActive || !socketRef.current || !userStreamRef.current) return;
        const queuedJoins = pendingJoinsRef.current.splice(0);
        queuedJoins.forEach((socketId) => {
          handleUserJoined(socketId, []);
        });
        const queuedSignals = pendingSignalsRef.current.splice(0);
        queuedSignals.forEach(({ incomingSignal, callerID }) => {
          handleSignal(incomingSignal, callerID);
        });
      };

      const startMediaAndJoin = async ({ emitJoin = true } = {}) => {
        if (!isEffectActive || !socketRef.current) return;
        if (userStreamRef.current) {
          if (userVideoRef.current && userVideoRef.current.srcObject !== userStreamRef.current) {
            userVideoRef.current.srcObject = userStreamRef.current;
            userVideoRef.current.play?.().catch(() => {});
          }
          flushPendingWebRTC();
          if (emitJoin && socketRef.current.connected) {
            emitJoinCall();
          }
          return;
        }

        if (!mediaPromiseRef.current) {
          mediaStartedRef.current = true;
          mediaPromiseRef.current = (async () => {
            const stream = await getUserMediaWithFallback();
            await iceConfigPromise;
            if (!isEffectActive || !socketRef.current) {
              stream.getTracks().forEach((track) => {
                try { track.stop(); } catch (e) {}
              });
              return null;
            }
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
              userVideoRef.current.play?.().catch(() => {});
            }
            return stream;
          })().catch((mediaErr) => {
            mediaStartedRef.current = false;
            mediaPromiseRef.current = null;
            throw mediaErr;
          });
        }

        try {
          const stream = await mediaPromiseRef.current;
          if (!stream || !isEffectActive || !socketRef.current) return;
          flushPendingWebRTC();
          if (emitJoin && socketRef.current.connected) {
            emitJoinCall();
          }
        } catch (mediaErr) {
          if (!isEffectActive) return;
          console.error('Error accessing media devices:', mediaErr);
          mediaErrorRef.current = true;
          pendingSignalsRef.current = [];
          pendingJoinsRef.current = [];
          setConnectionStatus('failed');

          let errorKey = 'meeting:errors.allowMedia';
          if (mediaErr.name === 'NotAllowedError') {
            errorKey = 'meeting:errors.permissionDenied';
          } else if (mediaErr.name === 'NotFoundError') {
            errorKey = 'meeting:errors.noDeviceFound';
          } else if (mediaErr.name === 'NotReadableError') {
            errorKey = 'meeting:errors.deviceInUse';
          }

          setError(errorKey);
        }
      };

      const handleConnect = () => {
        console.log('✓ Socket connected:', socketRef.current.id);
        console.log('Transport:', socketRef.current.io.engine.transport.name);
        if (mediaErrorRef.current) {
          console.warn('Skipping join transition due to local media error');
          return;
        }
        if (hasAdmittedRef.current) {
          console.log('🔄 Reconnected - cleaning stale peers and rejoining meeting:', normalizedMeetingId);
          peersRef.current.forEach((peerObj) => {
            try {
              peerObj.peer.destroy();
            } catch (e) {}
          });
          peersRef.current = [];
          pendingSignalsRef.current = [];
          pendingJoinsRef.current = [];
          setPeers([]);
          hasAdmittedRef.current = false;
          if (preflightIsHost) {
            startMediaAndJoin();
          } else {
            emitJoinCall();
          }
          return;
        }
        if (preflightIsHost) {
          startMediaAndJoin();
        } else {
          // Non-hosts request entry via waiting room before acquiring media or entering meeting UI
          emitJoinCall();
        }
      };

      const handleConnectError = (err) => {
        console.error('❌ Socket connection error:', err);
        
        if (err.message && (err.message.includes('Authentication') || err.message.includes('token'))) {
          setConnectionStatus('failed');
          setError('meeting:errors.authFailedServer');
          setTimeout(() => navigate('/authentication'), 3000);
        } else {
          console.warn('⚠️ Transient connection error, Socket.IO will retry:', err.message);
        }
      };

      const handleDisconnect = (reason) => {
        console.log('Socket disconnected:', reason);
        if (reason === 'io server disconnect') {
          socketRef.current.connect();
        }
      };

      const handleReconnect = (attemptNumber) => {
        console.log('Socket reconnected after', attemptNumber, 'attempts');
        if (mediaErrorRef.current) return;
        if (!hasJoinedRef.current) {
          if (preflightIsHost) {
            startMediaAndJoin();
          } else {
            emitJoinCall();
          }
        }
      };

      const handleReconnectFailed = () => {
        console.error('Socket reconnection failed');
        setConnectionStatus('failed');
        setError('meeting:errors.reconnectFailed');
      };

      const handleMeetingJoined = (data) => {
        if (!isEffectActive) return;
        hasAdmittedRef.current = true;
        hasJoinedRef.current = true;
        setIsMeetingHost(Boolean(data?.isHost));
        if (!mediaErrorRef.current) {
          setConnectionStatus('connected');
          setError('');
          // If server admitted directly without a prior join-approved event (e.g. rolling deploy),
          // acquire local media immediately without re-emitting join-call so buffered signals flush cleanly.
          if (!userStreamRef.current) {
            startMediaAndJoin({ emitJoin: false });
          } else {
            flushPendingWebRTC();
          }
        }
      };

      const handleWaitingForApproval = (data) => {
        if (!isEffectActive) return;
        hasAdmittedRef.current = false;
        setWaitingHostOnline(Boolean(data?.hostOnline));
        setConnectionStatus('waiting');
        setError('');
      };

      const handleWaitingHostStatus = (data) => {
        if (!isEffectActive) return;
        setWaitingHostOnline(Boolean(data?.hostOnline));
      };

      const handleWaitingRoomUpdated = (data) => {
        if (!isEffectActive) return;
        const nextRequests = Array.isArray(data?.requests) ? data.requests : [];
        const nextIds = new Set(nextRequests.map((r) => r.socketId));

        // Notify host only for newly added requests
        const newReq = nextRequests.find((r) => !knownWaitingIdsRef.current.has(r.socketId));
        knownWaitingIdsRef.current = nextIds;

        setPendingRequests(nextRequests);
        setProcessingRequestIds((prev) => {
          const next = {};
          Object.keys(prev).forEach((id) => {
            if (nextIds.has(id)) next[id] = prev[id];
          });
          return next;
        });
        decisionInFlightRef.current.forEach((id) => {
          if (!nextIds.has(id)) decisionInFlightRef.current.delete(id);
        });

        setWaitingNotif((prev) => {
          if (newReq) return newReq;
          if (prev && !nextIds.has(prev.socketId)) return null;
          return prev;
        });
      };

      const handleJoinApproved = async () => {
        if (!isEffectActive) return;
        setConnectionStatus('approved');
        setError('');
        await startMediaAndJoin();
      };

      const handleJoinRejected = () => {
        if (!isEffectActive) return;
        hasAdmittedRef.current = false;
        hasJoinedRef.current = false;
        mediaStartedRef.current = false;
        mediaPromiseRef.current = null;
        pendingSignalsRef.current = [];
        pendingJoinsRef.current = [];
        setConnectionStatus('rejected');
        setError('');
        if (userStreamRef.current) {
          userStreamRef.current.getTracks().forEach((t) => {
            try { t.stop(); } catch {}
          });
          userStreamRef.current = null;
        }
      };

      const handleWaitingTimeout = () => {
        if (!isEffectActive) return;
        hasAdmittedRef.current = false;
        hasJoinedRef.current = false;
        pendingSignalsRef.current = [];
        pendingJoinsRef.current = [];
        setConnectionStatus('timeout');
      };

      // Handle user joined
      const handleUserJoined = (socketId, participants) => {
        console.log('User joined:', socketId, 'Total participants:', participants.length);
        
        if (!socketRef.current || socketId === socketRef.current.id) {
          console.log('Ignoring self join event');
          return;
        }
        
        const existingPeer = peersRef.current.find((p) => p.peerID === socketId);
        if (existingPeer) {
          console.log('Peer already exists, skipping duplicate:', socketId);
          return;
        }

        if (!userStreamRef.current) {
          console.warn('Local stream not ready yet, buffering user-joined for:', socketId);
          if (!pendingJoinsRef.current.includes(socketId)) {
            pendingJoinsRef.current.push(socketId);
          }
          return;
        }

        console.log('Creating new peer connection for:', socketId);
        const outgoingStream = (screenTrackRef.current && screenTrackRef.current.readyState === 'live')
          ? new MediaStream([screenTrackRef.current, ...(userStreamRef.current?.getAudioTracks() || [])])
          : userStreamRef.current;
        const peerData = createPeer(socketId, socketRef.current.id, outgoingStream);
        
        peersRef.current.push({
          peerID: socketId,
          peer: peerData,
        });

        setPeers([...peersRef.current]);
      };

      const handleSignal = (incomingSignal, callerID) => {
        console.log('Received signal from:', callerID, 'Signal type:', incomingSignal?.type);
        
        if (!incomingSignal || typeof incomingSignal !== 'object') {
          console.error('Invalid signal data received:', incomingSignal);
          return;
        }

        if (!callerID || !socketRef.current) {
          console.error('No caller ID in signal');
          return;
        }
        
        if (callerID === socketRef.current.id) {
          console.log('Ignoring signal from self:', callerID);
          return;
        }
        
        const item = peersRef.current.find((p) => p.peerID === callerID);
        if (item) {
          try {
            item.peer.signal(incomingSignal);
            console.log('Successfully signaled existing peer:', callerID);
          } catch (err) {
            console.error('Error signaling existing peer:', err);
            const updatedPeers = peersRef.current.filter((p) => p.peerID !== callerID);
            peersRef.current = updatedPeers;
            setPeers(updatedPeers);
          }
        } else {
          if (!userStreamRef.current) {
            console.warn('Local stream not ready yet, buffering signal from:', callerID);
            if (pendingSignalsRef.current.length < 30) {
              pendingSignalsRef.current.push({ incomingSignal, callerID });
            }
            return;
          }
          try {
            console.log('Creating new peer from signal:', callerID);
            const outgoingStream = (screenTrackRef.current && screenTrackRef.current.readyState === 'live')
              ? new MediaStream([screenTrackRef.current, ...(userStreamRef.current?.getAudioTracks() || [])])
              : userStreamRef.current;
            const peer = addPeer(incomingSignal, callerID, outgoingStream);
            const newPeerObj = {
              peerID: callerID,
              peer,
            };
            peersRef.current.push(newPeerObj);
            
            setPeers((prevPeers) => {
              const isDuplicate = prevPeers.some(p => p.peerID === callerID);
              if (isDuplicate) {
                console.warn('Duplicate peer detected in state, ignoring:', callerID);
                return prevPeers;
              }
              return [...prevPeers, newPeerObj];
            });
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
        setRaisedHandsMap((prev) => {
          if (!prev[socketId]) return prev;
          const next = { ...prev };
          delete next[socketId];
          return next;
        });
        setParticipantNames((prev) => {
          if (!prev[socketId]) return prev;
          const next = { ...prev };
          delete next[socketId];
          return next;
        });
        setReactionsBySocket((prev) => {
          if (!prev[socketId]) return prev;
          const next = { ...prev };
          delete next[socketId];
          return next;
        });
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
        const raw = errorMsg?.code || errorMsg?.message || '';
        const translated = translateErrorMessage(raw, i18n.t, 'meeting:errors.genericError');
        if (
          errorMsg?.code === 'MEETING_PRIVATE' ||
          errorMsg?.code === 'MEETING_GRANT_EXPIRED' ||
          errorMsg?.requiresPassword
        ) {
          try {
            sessionStorage.removeItem(`apna_meeting_grant_${normalizedMeetingId}`);
          } catch {}
          accessGrantRef.current = null;
          hasJoinedRef.current = false;
          hasAdmittedRef.current = false;
          setPasswordError(translated);
          setNeedsPassword(true);
          setConnectionStatus('password_required');
          return;
        }
        if (errorMsg?.code === 'REQUEST_NOT_FOUND' || errorMsg?.code === 'MEETING_FULL') {
          decisionInFlightRef.current.clear();
          setProcessingRequestIds({});
        }
        setError(translated);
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

      // ==================== RAISE HAND & REACTIONS HANDLERS ====================

      const handleRoomState = (data) => {
        if (!data || typeof data !== 'object') return;
        if (Array.isArray(data.participants)) {
          const nextNames = {};
          data.participants.forEach((p) => {
            if (p?.socketId && typeof p.username === 'string') {
              nextNames[p.socketId] = p.username;
            }
          });
          setParticipantNames(nextNames);
        }
        if (Array.isArray(data.raisedHands)) {
          const nextHands = {};
          data.raisedHands.forEach((h) => {
            if (h?.socketId) {
              nextHands[h.socketId] = h;
            }
          });
          setRaisedHandsMap(nextHands);
          setIsHandRaised(Boolean(socketRef.current?.id && nextHands[socketRef.current.id]));
        }
      };

      const handleParticipantInfo = (data) => {
        if (!data?.socketId || typeof data.username !== 'string') return;
        setParticipantNames((prev) => ({ ...prev, [data.socketId]: data.username }));
      };

      const handleHandUpdated = (data) => {
        if (!data || typeof data !== 'object' || !data.socketId) return;
        if (Array.isArray(data.raisedHands)) {
          const nextHands = {};
          data.raisedHands.forEach((h) => {
            if (h?.socketId) nextHands[h.socketId] = h;
          });
          setRaisedHandsMap(nextHands);
        } else {
          setRaisedHandsMap((prev) => {
            const next = { ...prev };
            if (data.raised) {
              next[data.socketId] = { socketId: data.socketId, username: data.username, raisedAt: data.raisedAt };
            } else {
              delete next[data.socketId];
            }
            return next;
          });
        }
        if (data.socketId === socketRef.current?.id) {
          setIsHandRaised(Boolean(data.raised));
        } else if (data.raised) {
          const displayName = data.username || i18n.t('meeting:guest');
          setHandNotification(i18n.t('meeting:handRaisedNotice', { name: displayName }));
          if (handNotifTimerRef.current) clearTimeout(handNotifTimerRef.current);
          handNotifTimerRef.current = setTimeout(() => {
            setHandNotification('');
            handNotifTimerRef.current = null;
          }, 4000);
        }
      };

      const handleEmojiReaction = (data) => {
        if (!data?.socketId || !data?.emoji || !REACTION_EMOJIS.includes(data.emoji)) return;
        const reactionId = data.id || `${data.socketId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const leftOffset = 20 + Math.floor(Math.random() * 60);
        setReactionsBySocket((prev) => {
          const existing = prev[data.socketId] || [];
          const nextList = [...existing, { id: reactionId, emoji: data.emoji, leftOffset }].slice(-MAX_REACTIONS_PER_CARD);
          return { ...prev, [data.socketId]: nextList };
        });
        const timer = setTimeout(() => {
          reactionTimersRef.current.delete(timer);
          setReactionsBySocket((prev) => {
            const existing = prev[data.socketId];
            if (!existing) return prev;
            const filtered = existing.filter((item) => item.id !== reactionId);
            if (filtered.length === 0) {
              const next = { ...prev };
              delete next[data.socketId];
              return next;
            }
            return { ...prev, [data.socketId]: filtered };
          });
        }, REACTION_DURATION_MS);
        reactionTimersRef.current.add(timer);
      };

      if (!isEffectActive || !socketRef.current) {
        return;
      }
      socketRef.current.on('connect', handleConnect);
      socketRef.current.on('connect_error', handleConnectError);
      socketRef.current.on('disconnect', handleDisconnect);
      socketRef.current.on('reconnect', handleReconnect);
      socketRef.current.on('reconnect_failed', handleReconnectFailed);
      socketRef.current.on('meeting-joined', handleMeetingJoined);
      socketRef.current.on('waiting-for-approval', handleWaitingForApproval);
      socketRef.current.on('waiting-host-status', handleWaitingHostStatus);
      socketRef.current.on('waiting-room-updated', handleWaitingRoomUpdated);
      socketRef.current.on('join-approved', handleJoinApproved);
      socketRef.current.on('join-rejected', handleJoinRejected);
      socketRef.current.on('waiting-timeout', handleWaitingTimeout);
      socketRef.current.on('user-joined', handleUserJoined);
      socketRef.current.on('signal', handleSignal);
      socketRef.current.on('user-left', handleUserLeft);
      socketRef.current.on('chat-message', handleChatMessage);
      socketRef.current.on('existing-messages', handleExistingMessages);
      socketRef.current.on('error', handleSocketError);
      socketRef.current.on('transcript-started', handleTranscriptStarted);
      socketRef.current.on('transcript-segment', handleTranscriptSegment);
      socketRef.current.on('transcript-stopped', handleTranscriptStopped);
      socketRef.current.on('room-state', handleRoomState);
      socketRef.current.on('participant-info', handleParticipantInfo);
      socketRef.current.on('hand-updated', handleHandUpdated);
      socketRef.current.on('emoji-reaction', handleEmojiReaction);
    };

    initializeMeeting();

    return () => {
      // Cleanup
      isEffectActive = false;
      console.log('Cleaning up meeting...');
      requestAbortController.abort();
      if (iceTimeout) clearTimeout(iceTimeout);
      
      // Clear race condition flag
      isStoppingScreenShareRef.current = false;
      
      // FIX #2: Clear transcription active flag
      recognitionIsActiveRef.current = false;
      
      // Stop transcription if active
      if (isTranscribing && recognitionRef.current) {
        try {
          recognitionRef.current.abort();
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
        try {
          screenTrackRef.current.onended = null;
          screenTrackRef.current.stop();
        } catch (err) {
          console.error('Error stopping screen track:', err);
        }
        screenTrackRef.current = null;
      }

      if (displayStreamRef.current) {
        displayStreamRef.current.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch (err) {}
        });
        displayStreamRef.current = null;
      }
      
      if (socketRef.current) {
        socketRef.current.removeAllListeners();
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      reactionTimers.forEach((timer) => clearTimeout(timer));
      reactionTimers.clear();
      pendingSignalsRef.current = [];
      pendingJoinsRef.current = [];
      mediaPromiseRef.current = null;
      if (handNotifTimerRef.current) {
        clearTimeout(handNotifTimerRef.current);
        handNotifTimerRef.current = null;
      }
      hasJoinedRef.current = false;
      
      peersRef.current.forEach((peerObj) => {
        peerObj.peer.destroy();
      });
      
      peersRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meetingId, token, navigate, authRevision]);

  const createPeer = (userToSignal, callerID, stream) => {
    const peer = new Peer({
      initiator: true,
      trickle: false,
      stream,
      config: iceServersRef.current,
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
      config: iceServersRef.current,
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
    // Prevent duplicate screen share attempts while starting or stopping
    if (isStartingScreenShareRef.current || isStoppingScreenShareRef.current) {
      console.warn('Screen sharing operation already in progress');
      return;
    }

    if (screenShare) {
      await stopScreenShare();
      return;
    }

    // Prevent race condition - disallow multiple concurrent attempts
    if (screenTrackRef.current || displayStreamRef.current) {
      console.warn('Screen sharing stream already active');
      return;
    }

    // Check browser/device screen-sharing support before attempting capture
    const capability = getScreenShareCapability();
    if (!capability.supported) {
      setError(capability.errorKey);
      return;
    }

    // Verify camera stream exists before requesting display media
    const originalVideoTrack = userStreamRef.current?.getVideoTracks()[0];
    if (!originalVideoTrack) {
      setError('meeting:errors.noVideoTrack');
      return;
    }

    originalVideoTrackRef.current = originalVideoTrack;
    isStartingScreenShareRef.current = true;
    setIsScreenShareLoading(true);
    setError('');
    setScreenShareWarning('');

    const isSelfMeetingCapture = (track) => {
      if (!track) return false;
      const settings = typeof track.getSettings === 'function' ? track.getSettings() : {};
      const displaySurface = settings?.displaySurface || '';
      if (displaySurface === 'monitor') return false;

      const label = (track.label || '').toLowerCase();
      if (!label || label.startsWith('screen:')) return false;

      const docTitle = (typeof document !== 'undefined' && document.title) ? document.title.trim().toLowerCase() : '';
      const originHost = (typeof window !== 'undefined' && window.location?.host) ? window.location.host.toLowerCase() : '';
      const normalizedMeetingId = (meetingId || '').trim().toLowerCase();

      const matchesTitle = Boolean(docTitle && docTitle.length > 2 && label.includes(docTitle));
      const matchesOrigin = Boolean(originHost && label.includes(originHost));
      const matchesMeetingId = Boolean(normalizedMeetingId && normalizedMeetingId.length >= 4 && label.includes(normalizedMeetingId));
      const matchesKnownAppLabel =
        label.includes('apna video call') ||
        label.includes('video conferencing app') ||
        label.includes('current tab');

      return (
        (displaySurface === 'browser' || displaySurface === 'window' || !displaySurface) &&
        (matchesTitle || matchesOrigin || matchesMeetingId || matchesKnownAppLabel)
      );
    };

    try {
      // Call getDisplayMedia immediately inside click handler.
      // Mobile browsers receive minimal standard constraints to preserve user-gesture activation
      // and avoid rejecting desktop-only capture hints (selfBrowserSurface/surfaceSwitching/systemAudio).
      let screenStream;
      try {
        if (capability.isMobile) {
          screenStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: false,
          });
        } else {
          try {
            screenStream = await navigator.mediaDevices.getDisplayMedia({
              video: true,
              audio: false,
              selfBrowserSurface: 'exclude',
              surfaceSwitching: 'include',
              systemAudio: 'exclude',
            });
          } catch (constraintError) {
            if (
              (constraintError?.name === 'TypeError' || constraintError?.name === 'OverconstrainedError') &&
              typeof navigator.mediaDevices?.getDisplayMedia === 'function'
            ) {
              screenStream = await navigator.mediaDevices.getDisplayMedia({
                video: true,
                audio: false,
              });
            } else {
              throw constraintError;
            }
          }
        }
      } catch (displayMediaError) {
        const errName = displayMediaError?.name || '';
        if (errName === 'AbortError') {
          setError('meeting:errors.screenShareCancelled');
        } else if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setError('meeting:errors.screenShareDenied');
        } else if (errName === 'SecurityError') {
          setError('meeting:errors.screenShareSecurity');
        } else if (errName === 'NotSupportedError' || errName === 'TypeError') {
          setError(capability.unsupportedKey);
        } else if (errName === 'NotFoundError') {
          setError('meeting:errors.noScreenAvailable');
        } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
          setError('meeting:errors.screenCaptureFailed');
        } else {
          setError('meeting:errors.screenShareFailed');
        }
        console.error('getDisplayMedia error:', displayMediaError);
        return;
      }

      if (!isMountedRef.current) {
        screenStream?.getTracks().forEach((t) => {
          try { t.stop(); } catch {}
        });
        return;
      }

      // Discard any unexpected audio tracks returned despite audio: false
      screenStream?.getAudioTracks().forEach((t) => {
        try {
          t.stop();
          screenStream.removeTrack(t);
        } catch {}
      });

      const screenTrack = screenStream?.getVideoTracks()[0];
      if (!screenTrack) {
        setError('meeting:errors.screenCaptureFailed');
        screenStream?.getTracks().forEach((t) => {
          try { t.stop(); } catch {}
        });
        return;
      }

      console.log('CRITICAL: Screen track obtained:', {
        trackID: screenTrack.id,
        readyState: screenTrack.readyState,
        enabled: screenTrack.enabled,
        label: screenTrack.label,
        displaySurface: screenTrack.getSettings?.()?.displaySurface
      });

      setScreenShareWarning(isSelfMeetingCapture(screenTrack) ? 'meeting:warnings.selfShareMirror' : '');

      // Store the single active display stream and track
      displayStreamRef.current = screenStream;
      screenTrackRef.current = screenTrack;

      // Detect when user clicks browser's native Stop Sharing button (avoid stale state closure)
      screenTrack.onended = async () => {
        console.log('Screen share ended by user (browser stop button clicked)');
        if (screenTrackRef.current && !isStoppingScreenShareRef.current) {
          await stopScreenShare();
        }
      };

      setScreenShare(true);

      // Keep local video element on camera stream to prevent recursive hall-of-mirrors preview
      if (userVideoRef.current && userStreamRef.current) {
        userVideoRef.current.srcObject = userStreamRef.current;
      }

      // Send the display track to all existing peers via replaceTrack
      console.log(`Sending screen track to ${peersRef.current.length} peers`);

      const updatePromises = peersRef.current.map(async ({ peer, peerID }) => {
        try {
          const pc = peer._pc;
          if (!pc) {
            console.warn(`No PeerConnection for peer: ${peerID}`);
            return;
          }

          const senders = pc.getSenders();
          const videoSender = senders.find(s => s.track?.kind === 'video')
            || pc.getTransceivers().find(t => t.receiver?.track?.kind === 'video')?.sender;

          if (!videoSender) {
            console.error(`ERROR: No video sender found for peer: ${peerID}`);
            return;
          }

          await videoSender.replaceTrack(screenTrack);
          console.log(`✓ Screen track (${screenTrack.id}) sent to peer: ${peerID}`);
        } catch (err) {
          console.error(`ERROR: Failed to send screen track to peer ${peerID}:`, err);
        }
      });

      await Promise.all(updatePromises);
      setError('');
      console.log('✓ Screen sharing started successfully');
    } catch (error) {
      console.error('Unexpected error in toggleScreenShare:', error);

      if (screenTrackRef.current) {
        try {
          screenTrackRef.current.onended = null;
          screenTrackRef.current.stop();
        } catch (err) {
          console.error('Error cleaning up screen track:', err);
        }
        screenTrackRef.current = null;
      }

      if (displayStreamRef.current) {
        displayStreamRef.current.getTracks().forEach(t => t.stop());
        displayStreamRef.current = null;
      }

      setScreenShare(false);
      
      // Restore camera stream to local video element and all peers
      if (originalVideoTrackRef.current && originalVideoTrackRef.current.readyState === 'live' && userStreamRef.current) {
        try {
          if (userVideoRef.current) {
            userVideoRef.current.srcObject = userStreamRef.current;
            console.log('Restored camera stream to local video element');
          }
          
          const updatePromises = peersRef.current.map(async ({ peer, peerID }) => {
            try {
              const pc = peer._pc;
              if (!pc) return;
              
              const senders = pc.getSenders();
              const videoSender = senders.find(s => s.track?.kind === 'video')
                || pc.getTransceivers().find(t => t.receiver?.track?.kind === 'video')?.sender;
              if (videoSender) {
                await videoSender.replaceTrack(originalVideoTrackRef.current);
                console.log(`Restored camera for peer ${peerID}`);
              }
            } catch (err) {
              console.error(`Failed to restore camera for peer ${peerID}:`, err);
            }
          });
          
          await Promise.all(updatePromises);
        } catch (err) {
          console.error('Error during error recovery:', err);
        }
      }
      
      setError('meeting:errors.screenShareFailed');
      setScreenShare(false);
    } finally {
      isStartingScreenShareRef.current = false;
      setIsScreenShareLoading(false);
    }
  };

  const stopScreenShare = async () => {
    try {
      // Guard: prevent race condition if already stopping
      if (isStoppingScreenShareRef.current) {
        console.log('Screen share stop already in progress');
        return;
      }

      if (!screenTrackRef.current && !screenShare) {
        console.log('Screen share already stopped');
        return;
      }

      // Set flag to prevent concurrent stop operations
      isStoppingScreenShareRef.current = true;

      console.log('Stopping screen share...');
      
      // Stop the screen sharing track
      if (screenTrackRef.current) {
        try {
          screenTrackRef.current.onended = null; // Clear handler to prevent callback loops
          screenTrackRef.current.stop();
          console.log('Screen track stopped');
        } catch (err) {
          console.error('Error stopping screen track:', err);
        }
        screenTrackRef.current = null; // Clear the reference immediately
      }
      
      // Prefer the existing live camera track to avoid hardware contention on Windows/Firefox
      let cameraTrack = null;
      let freshStreamUsed = false;

      if (originalVideoTrackRef.current && originalVideoTrackRef.current.readyState === 'live') {
        cameraTrack = originalVideoTrackRef.current;
        console.log('✓ Reusing live original camera track');
      } else {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ 
            video: { 
              width: { ideal: 1280 },
              height: { ideal: 720 }
            } 
          });
          cameraTrack = stream.getVideoTracks()[0];
          freshStreamUsed = true;
          console.log('✓ Fresh camera stream obtained');
        } catch (err) {
          console.warn('Failed to get HD camera, trying basic constraint:', err.message);
          try {
            const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true });
            cameraTrack = fallbackStream.getVideoTracks()[0];
            freshStreamUsed = true;
            console.log('Using fallback camera stream');
          } catch (fallbackErr) {
            console.error('All camera restoration attempts failed:', fallbackErr);
            setError('meeting:errors.cameraRestoreFailed');
            setScreenShare(false);
            setUserVideoAudio((prev) => ({ ...prev, video: false }));
            screenTrackRef.current = null;
            isStoppingScreenShareRef.current = false;
            return;
          }
        }
      }

      if (!cameraTrack) {
        throw new Error('Could not obtain camera track');
      }

      // Ensure userStreamRef.current holds the restored camera track
      if (userStreamRef.current) {
        if (freshStreamUsed) {
          originalVideoTrackRef.current = cameraTrack;
          const currentVideoTracks = userStreamRef.current.getVideoTracks();
          currentVideoTracks.forEach(track => {
            userStreamRef.current.removeTrack(track);
            if (track !== cameraTrack) {
              try {
                track.stop();
              } catch (err) {}
            }
          });
          userStreamRef.current.addTrack(cameraTrack);
          console.log('Fresh camera track added to user stream');
        } else if (!userStreamRef.current.getVideoTracks().includes(cameraTrack)) {
          userStreamRef.current.addTrack(cameraTrack);
        }
      }

      // Update all peers synchronously to avoid race conditions
      const updatePromises = peersRef.current.map(async ({ peer, peerID }) => {
        try {
          const sender = peer._pc?.getSenders()?.find(s => s.track?.kind === 'video')
            || peer._pc?.getTransceivers()?.find(t => t.receiver?.track?.kind === 'video')?.sender;
          if (sender) {
            await sender.replaceTrack(cameraTrack);
            console.log(`✓ Camera track restored for peer: ${peerID}`);
          } else {
            console.warn(`No video sender found for peer: ${peerID}`);
          }
        } catch (err) {
          console.error(`Failed to restore camera for peer ${peerID}:`, err);
        }
      });

      await Promise.all(updatePromises);

      // CRITICAL FIX: Restore camera stream to local video element
      if (userVideoRef.current && userStreamRef.current) {
        userVideoRef.current.srcObject = userStreamRef.current;
        console.log('✓ Camera stream restored to local video element');
      }

      // Clear screen share references and stop any remaining display tracks
      screenTrackRef.current = null;
      if (displayStreamRef.current) {
        displayStreamRef.current.getTracks().forEach(t => {
          try { t.stop(); } catch (e) {}
        });
        displayStreamRef.current = null;
      }
      
      // Update state
      setScreenShare(false);
      setScreenShareWarning('');
      setUserVideoAudio((prev) => ({ ...prev, video: true }));
      setError('');
      
      console.log('✓ Screen sharing stopped, camera fully restored');
    } catch (error) {
      console.error('Error in stopScreenShare:', error);
      setError('meeting:errors.screenStopFailed');
      setScreenShare(false);
      screenTrackRef.current = null;
    } finally {
      // Always clear the stopping flag
      isStoppingScreenShareRef.current = false;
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

  const toggleRaiseHand = () => {
    if (!socketRef.current || !socketRef.current.connected) return;
    const now = Date.now();
    if (now - lastHandToggleRef.current < HAND_TOGGLE_DEBOUNCE_MS) return;
    lastHandToggleRef.current = now;
    const nextRaised = !isHandRaised;
    socketRef.current.emit('raise-hand', { raised: nextRaised });
  };

  const sendReaction = (emoji) => {
    if (!socketRef.current || !socketRef.current.connected) return;
    if (!REACTION_EMOJIS.includes(emoji)) return;
    const now = Date.now();
    if (now - lastReactionSentRef.current < REACTION_COOLDOWN_MS) return;
    lastReactionSentRef.current = now;
    socketRef.current.emit('emoji-reaction', { emoji });
    setShowReactionPicker(false);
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
        setError('meeting:linkCopied');
        setTimeout(() => setError(''), 2000);
      })
      .catch(() => {
        setError('meeting:copyFailed');
      });
  };

  // ==================== TRANSCRIPT CONTROL FUNCTIONS ====================
  
  const startTranscription = async () => {
    try {
      setTranscriptError('');
      setTranscriptSegments([]); // Clear previous segments
      
      // Check browser support
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        console.error('❌ Speech recognition not supported in this browser.');
        setTranscriptError('transcription:errors.unsupportedBrowser');
        return;
      }

      console.log('📝 Starting transcription for meeting:', meetingId);
      console.log('📝 Backend URL:', API_ENDPOINTS.START_TRANSCRIPTION);

      const speechLocale = getSpeechRecognitionLocale();

      // Start transcription on backend
      const response = await fetch(API_ENDPOINTS.START_TRANSCRIPTION, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          meetingCode: meetingId,
          language: speechLocale
        })
      });

      console.log('📝 Backend response status:', response.status);
      const data = await response.json();
      console.log('📝 Backend response data:', data);
      
      if (!response.ok) {
        throw new Error(translateErrorMessage(data?.message, i18n.t, 'transcription:errors.startFailed'));
      }

      console.log('✓ Backend transcription started:', data);

      // FIX #2: Initialize speech recognition
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = speechLocale;
      recognition.maxAlternatives = 1;

      // FIX #2: Mark recognition as active using ref before starting
      recognitionIsActiveRef.current = true;

      recognition.onstart = () => {
        console.log('✓ Speech recognition started');
        setIsTranscribing(true);
        setShowTranscriptPanel(true);
        
        // FIX #2: Verify socket is connected before emitting
        if (socketRef.current && socketRef.current.connected) {
          socketRef.current.emit('transcript-started', meetingId);
        } else {
          console.warn('⚠️ Socket not connected, skipping transcript-started event');
        }
      };

      recognition.onresult = async (event) => {
        // FIX #2: Check if recognition is still supposed to be running
        if (!recognitionIsActiveRef.current) {
          console.log('⚠️ Ignoring results after transcription was stopped');
          return;
        }

        const results = event.results;
        const lastResult = results[results.length - 1];
        
        if (lastResult.isFinal) {
          const transcript = lastResult[0].transcript.trim();
          const confidence = lastResult[0].confidence;
          
          if (transcript.length > 0) {
            console.log('📝 Final transcript received:', { text: transcript, confidence, wordCount: transcript.split(/\s+/).length });
            
            // FIX #2: Double-check that transcription is still active
            if (!recognitionIsActiveRef.current) {
              console.log('⚠️ Ignoring segment after transcription stopped:', transcript);
              return;
            }
            
            const segment = {
              speaker: user?.username || i18n.t('transcription:speakerFallback'),
              speakerId: socketRef.current?.id || 'local',
              text: transcript,
              timestamp: new Date().toISOString(),
              confidence: confidence
            };

            console.log('📝 Creating segment:', segment);
            try {
              console.log('📝 Sending segment to backend:', { meetingCode: meetingId, speaker: segment.speaker, textLength: transcript.length });
              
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

              const responseData = await response.json();
              console.log('📝 Backend response:', response.status, responseData);

              if (!response.ok) {
                console.error('❌ Failed to save segment:', response.status, responseData);
              } else {
                console.log('✓ Segment saved successfully');
              }

              // FIX #2: Broadcast to other participants via Socket.IO
              if (socketRef.current && socketRef.current.connected) {
                socketRef.current.emit('transcript-segment', meetingId, segment);
                console.log('✓ Broadcast to other participants');
              } else {
                console.warn('⚠️ Socket not connected, skipping broadcast');
              }
              
              // Add to local state
              setTranscriptSegments(prev => [...prev, segment]);
            } catch (err) {
              console.error('❌ Error saving transcript segment:', err);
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
          setTranscriptError('transcription:errors.micDenied');
          recognitionIsActiveRef.current = false;
          setIsTranscribing(false);
          return;
        }
        
        if (event.error === 'network') {
          setTranscriptError('transcription:errors.networkError');
        } else {
          setTranscriptError(i18n.t('transcription:errors.speechGeneric', { error: event.error }));
        }
      };

      // FIX #2: Use ref to check if still active, not stale React state
      recognition.onend = () => {
        console.log('Speech recognition ended');
        
        // FIX #2: Restart if still supposed to be active (use ref, not state)
        if (recognitionIsActiveRef.current && recognitionRef.current) {
          try {
            console.log('Restarting speech recognition...');
            recognition.start();
          } catch (err) {
            console.error('Error restarting recognition:', err);
            recognitionIsActiveRef.current = false;
          }
        }
      };

      recognitionRef.current = recognition;
      recognition.start();

    } catch (error) {
      console.error('Error starting transcription:', error);
      setTranscriptError('transcription:errors.startFailed');
      setIsTranscribing(false);
      recognitionIsActiveRef.current = false;
    }
  };

  const stopTranscription = async () => {
    try {
      setIsTranscribing(false);
      
      // FIX #2: Mark recognition as inactive using ref BEFORE stopping
      // This prevents onend handler from restarting it
      recognitionIsActiveRef.current = false;
      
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
        if (socketRef.current && socketRef.current.connected) {
          socketRef.current.emit('transcript-stopped', meetingId);
        }
      }

    } catch (error) {
      console.error('Error stopping transcription:', error);
      setTranscriptError('transcription:errors.stopFailed');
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
      setTranscriptError('transcription:errors.downloadFailed');
    }
  };

  const resolveDisplayText = (value) => {
    if (!value || typeof value !== 'string') return '';
    return value.includes(':') ? t(value, { defaultValue: value }) : value;
  };

  const handlePrivatePasswordSubmit = async (e) => {
    e.preventDefault();
    if (!meetingPassword.trim() || isVerifyingPassword) return;
    setIsVerifyingPassword(true);
    setPasswordError('');
    try {
      const normalizedMeetingId = (meetingId || '').trim().toUpperCase();
      const result = await validateMeetingAccess(normalizedMeetingId, meetingPassword);
      if (result.success) {
        accessGrantRef.current = result.accessGrant || null;
        setMeetingPassword('');
        setNeedsPassword(false);
        setConnectionStatus('connecting');
        setAuthRevision((v) => v + 1);
      } else {
        setPasswordError(result.error || t('errors:incorrectPassword'));
      }
    } finally {
      setIsVerifyingPassword(false);
    }
  };

  if (needsPassword || connectionStatus === 'password_required') {
    return (
      <div className={styles.videoContainer}>
        <div className={styles.errorContainer}>
          <h2>{t('home:joinModal.title')}</h2>
          <p>{t('meeting:meetingIdLabel', { id: (meetingId || '').trim().toUpperCase() })}</p>
          <p>{t('home:joinModal.description')}</p>
          <form onSubmit={handlePrivatePasswordSubmit} className={styles.passwordPromptBox}>
            <label htmlFor="privateMeetingPassword" className={styles.passwordPromptLabel}>
              {t('home:joinModal.passwordLabel')}
            </label>
            <input
              id="privateMeetingPassword"
              type="password"
              value={meetingPassword}
              onChange={(e) => {
                setMeetingPassword(e.target.value);
                if (passwordError) setPasswordError('');
              }}
              placeholder={t('home:joinModal.passwordPlaceholder')}
              className={styles.passwordPromptInput}
              autoFocus
            />
            {passwordError && (
              <div className={styles.passwordPromptError} role="alert">
                {resolveDisplayText(passwordError)}
              </div>
            )}
            <div className={styles.errorActions}>
              <button
                type="submit"
                className={styles.btn}
                disabled={isVerifyingPassword || !meetingPassword.trim()}
              >
                {isVerifyingPassword ? t('home:joinModal.joining') : t('home:joinModal.confirm')}
              </button>
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => navigate('/home')}
              >
                {t('common:backToHome')}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const handleWaitingDecision = (requestSocketId, decision) => {
    if (!socketRef.current || !socketRef.current.connected) return;
    if (!requestSocketId || (decision !== 'approve' && decision !== 'reject')) return;
    if (decisionInFlightRef.current.has(requestSocketId)) return;
    decisionInFlightRef.current.add(requestSocketId);
    setProcessingRequestIds((prev) => ({ ...prev, [requestSocketId]: decision }));
    socketRef.current.emit('waiting-room-decision', { requestSocketId, decision });
  };

  const handleCancelWaiting = () => {
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('cancel-waiting');
      socketRef.current.disconnect();
    }
    navigate('/home');
  };

  const handleRequestAgain = () => {
    setConnectionStatus('connecting');
    setError('');
    setAuthRevision((v) => v + 1);
  };

  if (connectionStatus === 'waiting' || connectionStatus === 'approved' || connectionStatus === 'rejected' || connectionStatus === 'timeout') {
    const isWaiting = connectionStatus === 'waiting';
    const isApproved = connectionStatus === 'approved';
    const isRejected = connectionStatus === 'rejected';
    const statusBadgeClass = isApproved
      ? styles.waitingStatusApproved
      : isRejected
        ? styles.waitingStatusRejected
        : connectionStatus === 'timeout'
          ? styles.waitingStatusTimeout
          : styles.waitingStatusPending;
    const statusText = isApproved
      ? t('meeting:waitingRoom.statusApproved')
      : isRejected
        ? t('meeting:waitingRoom.statusRejected')
        : connectionStatus === 'timeout'
          ? t('meeting:waitingRoom.statusTimeout')
          : t('meeting:waitingRoom.statusWaiting');

    return (
      <div className={styles.videoContainer}>
        <div className={styles.connectingContainer}>
          <div className={styles.waitingCard}>
            <img
              src="/apna-logo.svg"
              alt={t('common:appName')}
              className={styles.waitingLogo}
              onError={(e) => { e.target.style.display = 'none'; }}
            />
            <div className={styles.waitingIconWrap}>
              {isWaiting && <div className={styles.spinner}></div>}
              {isApproved && <span className={styles.waitingBigIcon} aria-hidden="true">✅</span>}
              {isRejected && <span className={styles.waitingBigIcon} aria-hidden="true">🚫</span>}
              {connectionStatus === 'timeout' && <span className={styles.waitingBigIcon} aria-hidden="true">⏳</span>}
            </div>
            <span className={`${styles.waitingStatusBadge} ${statusBadgeClass}`}>
              {statusText}
            </span>
            <h2>
              {isApproved
                ? t('meeting:waitingRoom.approvedTitle')
                : isRejected
                  ? t('meeting:waitingRoom.rejectedTitle')
                  : connectionStatus === 'timeout'
                    ? t('meeting:waitingRoom.timeoutTitle')
                    : t('meeting:waitingRoom.title')}
            </h2>
            <p className={styles.waitingSubtitle}>
              {isApproved
                ? t('meeting:waitingRoom.approvedSubtitle')
                : isRejected
                  ? t('meeting:waitingRoom.rejectedSubtitle')
                  : connectionStatus === 'timeout'
                    ? t('meeting:waitingRoom.timeoutSubtitle')
                    : t('meeting:waitingRoom.subtitle')}
            </p>
            <div className={styles.waitingMeta}>
              <span>{t('meeting:meetingIdLabel', { id: (meetingId || '').trim().toUpperCase() })}</span>
              {user?.username && <span className={styles.waitingUserChip}>{user.username}</span>}
              {isWaiting && (
                <span className={waitingHostOnline ? styles.hostOnlineChip : styles.hostOfflineChip}>
                  ● {waitingHostOnline ? t('meeting:waitingRoom.hostOnline') : t('meeting:waitingRoom.hostOffline')}
                </span>
              )}
            </div>
            <div className={styles.errorActions}>
              {isWaiting && (
                <button type="button" className={styles.btnSecondary} onClick={handleCancelWaiting}>
                  {t('meeting:waitingRoom.cancelRequest')}
                </button>
              )}
              {connectionStatus === 'timeout' && (
                <button type="button" className={styles.btn} onClick={handleRequestAgain}>
                  {t('meeting:waitingRoom.requestAgain')}
                </button>
              )}
              {(isRejected || connectionStatus === 'timeout') && (
                <button type="button" className={styles.btnSecondary} onClick={() => navigate('/home')}>
                  {t('common:backToHome')}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (connectionStatus === 'connecting') {
    return (
      <div className={styles.videoContainer}>
        <div className={styles.connectingContainer}>
          <div className={styles.spinner}></div>
          <h2>{t('meeting:connecting')}</h2>
          <p>{t('meeting:meetingIdLabel', { id: meetingId })}</p>
        </div>
      </div>
    );
  }

  if (connectionStatus === 'failed' && error) {
    return (
      <div className={styles.videoContainer}>
        <div className={styles.errorContainer}>
          <h2>{t('meeting:connectionFailedTitle')}</h2>
          <p>{resolveDisplayText(error)}</p>
          <div className={styles.errorDetails}>
            <h3>{t('meeting:troubleshootingTitle')}</h3>
            <ul>
              <li>{t('meeting:troubleshooting.step1')}</li>
              <li>{t('meeting:troubleshooting.step2')}</li>
              <li>{t('meeting:troubleshooting.step3')}</li>
              <li>{t('meeting:troubleshooting.step4')}</li>
              <li>{t('meeting:troubleshooting.step5')}</li>
            </ul>
          </div>
          <div className={styles.errorActions}>
            <button className={styles.btn} onClick={() => window.location.reload()}>
              {t('common:retry')}
            </button>
            <button className={styles.btn} onClick={() => navigate('/home')}>
              {t('common:backToHome')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const selfSocketId = socketRef.current?.id || 'self';
  const raisedHandCount = Object.keys(raisedHandsMap).length;
  const knownPeerIds = new Set(peers.map((p) => p.peerID));
  const extraSocketIds = Array.from(new Set([...Object.keys(participantNames), ...Object.keys(raisedHandsMap)]))
    .filter((id) => id && id !== selfSocketId && !knownPeerIds.has(id));
  const participantList = [
    {
      socketId: selfSocketId,
      name: t('meeting:youLabel', { name: user?.username || t('meeting:guest') }),
      isSelf: true,
      handRaised: isHandRaised || Boolean(raisedHandsMap[selfSocketId]),
      raisedAt: raisedHandsMap[selfSocketId]?.raisedAt || null,
    },
    ...peers.map((peer, index) => ({
      socketId: peer.peerID,
      name: participantNames[peer.peerID] || t('meeting:participantLabel', { index: index + 1 }),
      isSelf: false,
      handRaised: Boolean(raisedHandsMap[peer.peerID]),
      raisedAt: raisedHandsMap[peer.peerID]?.raisedAt || null,
    })),
    ...extraSocketIds.map((socketId, idx) => ({
      socketId,
      name: participantNames[socketId] || raisedHandsMap[socketId]?.username || t('meeting:participantLabel', { index: peers.length + idx + 1 }),
      isSelf: false,
      handRaised: Boolean(raisedHandsMap[socketId]),
      raisedAt: raisedHandsMap[socketId]?.raisedAt || null,
    })),
  ].sort((a, b) => {
    if (a.handRaised !== b.handRaised) return a.handRaised ? -1 : 1;
    if (a.handRaised && b.handRaised) {
      return (a.raisedAt || '').localeCompare(b.raisedAt || '');
    }
    return a.isSelf ? -1 : b.isSelf ? 1 : 0;
  });

  return (
    <div className={styles.videoContainer}>
      <div className={styles.header}>
        <div className={styles.meetingInfo}>
          <h2>{t('meeting:headerCode', { id: meetingId })}</h2>
          <div className={styles.participantsWrap} ref={participantsPopoverRef}>
            <button
              type="button"
              className={`${styles.participantCount} ${raisedHandCount > 0 ? styles.participantCountRaised : ''}`}
              onClick={() => {
                setShowParticipants((prev) => !prev);
                setShowReactionPicker(false);
              }}
              aria-expanded={showParticipants}
              title={t('meeting:tooltips.participants')}
            >
              <span>👥 {t('meeting:participantCount', { count: peers.length + 1 })}</span>
              {raisedHandCount > 0 && (
                <span className={styles.raisedCountBadge} aria-label={t('meeting:statusHandRaised')}>
                  ✋ {raisedHandCount}
                </span>
              )}
            </button>
            {showParticipants && (
              <div className={styles.participantsPopover} role="dialog" aria-label={t('meeting:participantsTitle', { count: participantList.length })}>
                <div className={styles.participantsHeader}>
                  <span>{t('meeting:participantsTitle', { count: participantList.length })}</span>
                  <button type="button" onClick={() => setShowParticipants(false)} aria-label={t('common:close')}>✕</button>
                </div>
                <ul className={styles.participantsList}>
                  {participantList.map((p) => (
                    <li key={p.socketId} className={styles.participantRow}>
                      <span className={styles.participantRowName}>{p.name}</span>
                      {p.handRaised && (
                        <span className={styles.handListBadge} title={t('meeting:statusHandRaised')}>
                          ✋
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <button className={styles.copyBtn} onClick={copyMeetingLink}>
            📋 {t('meeting:copyLink')}
          </button>
        </div>
        <div className={styles.headerActions}>
          {isMeetingHost && pendingRequests.length > 0 && (
            <div className={styles.waitingWrap} ref={waitingPanelRef}>
              <button
                type="button"
                className={styles.waitingPillBtn}
                onClick={() => {
                  setShowWaitingPanel((prev) => {
                    if (!prev) setWaitingNotif(null);
                    return !prev;
                  });
                  setShowParticipants(false);
                  setShowReactionPicker(false);
                }}
                aria-expanded={showWaitingPanel}
              >
                <span aria-hidden="true">⏳</span>
                <span>{t('meeting:waitingRoom.pendingPill', { count: pendingRequests.length })}</span>
              </button>
              {showWaitingPanel && (
                <div
                  className={styles.waitingPopover}
                  role="dialog"
                  aria-label={t('meeting:waitingRoom.pendingTitle', { count: pendingRequests.length })}
                >
                  <div className={styles.participantsHeader}>
                    <span>{t('meeting:waitingRoom.pendingTitle', { count: pendingRequests.length })}</span>
                    <button type="button" onClick={() => setShowWaitingPanel(false)} aria-label={t('common:close')}>✕</button>
                  </div>
                  {pendingRequests.length === 0 ? (
                    <div className={styles.waitingEmpty}>{t('meeting:waitingRoom.pendingEmpty')}</div>
                  ) : (
                    <ul className={styles.participantsList}>
                      {pendingRequests.map((req) => {
                        const busy = Boolean(processingRequestIds[req.socketId]);
                        return (
                          <li key={req.socketId} className={styles.waitingRow}>
                            <div className={styles.waitingRowInfo}>
                              <span className={styles.participantRowName}>{req.username}</span>
                              <span className={styles.waitingRowStatus}>{t('meeting:waitingRoom.statusWaiting')}</span>
                            </div>
                            <div className={styles.waitingRowActions}>
                              <button
                                type="button"
                                className={styles.approveBtn}
                                disabled={busy}
                                onClick={() => handleWaitingDecision(req.socketId, 'approve')}
                              >
                                {t('meeting:waitingRoom.approve')}
                              </button>
                              <button
                                type="button"
                                className={styles.rejectBtn}
                                disabled={busy}
                                onClick={() => handleWaitingDecision(req.socketId, 'reject')}
                              >
                                {t('meeting:waitingRoom.reject')}
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
          <LanguageSelector variant="dark" compact />
          <button
            type="button"
            className={styles.aiBtn}
            onClick={() => window.dispatchEvent(new CustomEvent('apna:toggle-chatbot'))}
            aria-label={t('chatbot:openAria')}
            title={t('chatbot:assistantName')}
          >
            <span aria-hidden="true">🤖</span>
            <span>AI</span>
          </button>
          <button className={styles.leaveBtn} onClick={leaveMeeting}>
            {t('meeting:leaveMeeting')}
          </button>
        </div>
      </div>

      {error && error !== 'meeting:linkCopied' && (
        <div className={styles.notificationBar}>
          <ErrorMessage message={resolveDisplayText(error)} type="error" onClose={() => setError('')} />
        </div>
      )}

      {screenShareWarning && (
        <div className={styles.notificationBar}>
          <ErrorMessage
            message={resolveDisplayText(screenShareWarning)}
            type="warning"
            onClose={() => setScreenShareWarning('')}
          />
        </div>
      )}

      {error === 'meeting:linkCopied' && (
        <div className={styles.notificationBar}>
          <ErrorMessage message={t('meeting:linkCopied')} type="success" onClose={() => setError('')} />
        </div>
      )}

      {transcriptError && (
        <div className={styles.notificationBar}>
          <ErrorMessage message={resolveDisplayText(transcriptError)} type="error" onClose={() => setTranscriptError('')} />
        </div>
      )}

      {handNotification && (
        <div className={styles.notificationBar}>
          <ErrorMessage message={`✋ ${handNotification}`} type="info" onClose={() => setHandNotification('')} />
        </div>
      )}

      {isMeetingHost && waitingNotif && !showWaitingPanel && (
        <div className={styles.notificationBar}>
          <div className={styles.waitingToast} role="alert">
            <span className={styles.waitingToastText}>
              ⏳ {t('meeting:waitingRoom.requestNotice', { name: waitingNotif.username })}
            </span>
            <div className={styles.waitingRowActions}>
              <button
                type="button"
                className={styles.approveBtn}
                disabled={Boolean(processingRequestIds[waitingNotif.socketId])}
                onClick={() => handleWaitingDecision(waitingNotif.socketId, 'approve')}
              >
                {t('meeting:waitingRoom.approve')}
              </button>
              <button
                type="button"
                className={styles.rejectBtn}
                disabled={Boolean(processingRequestIds[waitingNotif.socketId])}
                onClick={() => handleWaitingDecision(waitingNotif.socketId, 'reject')}
              >
                {t('meeting:waitingRoom.reject')}
              </button>
              <button
                type="button"
                className={styles.waitingToastClose}
                onClick={() => setWaitingNotif(null)}
                aria-label={t('common:close')}
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={`${styles.videosContainer} ${showChat ? styles.videosWithChat : ''}`}>
        <div
          className={styles.videoGrid}
          data-count={peers.length + 1}
        >
          {/* User's own video */}
          <div className={`${styles.videoWrapper} ${isHandRaised ? styles.handRaisedCard : ''}`}>
            {/* CRITICAL FIX: Always render the video element, never replace it with placeholder */}
            {/* When screenShare=true, the userVideoRef.srcObject will contain the display stream */}
            <video
              ref={userVideoRef}
              autoPlay
              playsInline
              muted
              className={styles.video}
            />
            {isHandRaised && (
              <div className={styles.handBadgeOverlay} aria-label={t('meeting:statusHandRaised')}>
                <span aria-hidden="true">✋</span>
              </div>
            )}
            {(reactionsBySocket[selfSocketId]?.length > 0) && (
              <div className={styles.reactionLayer} aria-hidden="true">
                {reactionsBySocket[selfSocketId].map((item) => (
                  <span
                    key={item.id}
                    className={styles.floatingReaction}
                    style={{ left: `${item.leftOffset}%` }}
                  >
                    {item.emoji}
                  </span>
                ))}
              </div>
            )}
            <div className={styles.videoLabel}>
              <span className={styles.userName}>{t('meeting:youLabel', { name: user?.username || t('meeting:guest') })}</span>
              {!userVideoAudio.video && <span className={styles.statusBadge}>📷 {t('meeting:statusOff')}</span>}
              {!userVideoAudio.audio && <span className={styles.statusBadge}>🔇 {t('meeting:statusMuted')}</span>}
              {screenShare && <span className={styles.statusBadge}>🖥️ {t('meeting:statusSharing')}</span>}
              {isHandRaised && <span className={`${styles.statusBadge} ${styles.handStatusBadge}`}>✋</span>}
            </div>
          </div>

          {/* Other participants' videos */}
          {peers.map((peer, index) => (
            <Video
              key={peer.peerID}
              peer={peer.peer}
              peerID={peer.peerID}
              index={index}
              displayName={participantNames[peer.peerID]}
              isHandRaised={Boolean(raisedHandsMap[peer.peerID])}
              reactions={reactionsBySocket[peer.peerID] || []}
            />
          ))}
        </div>

        {showChat && (
          <div className={styles.chatPanel}>
            <div className={styles.chatHeader}>
              <h3>{t('chat:header', { count: messages.length })}</h3>
              <button onClick={() => setShowChat(false)} aria-label={t('chat:closeAria')}>✕</button>
            </div>
            <div className={styles.chatMessages}>
              {messages.length === 0 ? (
                <div className={styles.emptyChatMessage}>
                  <p>{t('chat:empty')}</p>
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
                placeholder={t('chat:placeholder')}
                maxLength={500}
              />
              <button type="submit" disabled={!message.trim()}>{t('chat:send')}</button>
            </form>
          </div>
        )}
      </div>

      <div className={styles.controlsDock} ref={reactionPickerRef}>
        {showReactionPicker && (
          <div className={styles.reactionPicker} role="menu" aria-label={t('meeting:reactionPickerAria')}>
            {REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className={styles.reactionEmojiBtn}
                onClick={() => sendReaction(emoji)}
                aria-label={t('meeting:sendReactionAria', { emoji })}
                role="menuitem"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
      <div className={styles.controls}>
        <button
          className={`${styles.controlBtn} ${!userVideoAudio.audio ? styles.off : ''}`}
          onClick={toggleAudio}
          title={userVideoAudio.audio ? t('meeting:tooltips.mute') : t('meeting:tooltips.unmute')}
          aria-label={userVideoAudio.audio ? t('meeting:controls.mute') : t('meeting:controls.unmute')}
        >
          <span className={styles.controlIcon}>{userVideoAudio.audio ? '🎤' : '🔇'}</span>
          <span className={styles.controlLabel}>{userVideoAudio.audio ? t('meeting:controls.mute') : t('meeting:controls.unmute')}</span>
        </button>
        
        <button
          className={`${styles.controlBtn} ${!userVideoAudio.video ? styles.off : ''}`}
          onClick={toggleVideo}
          title={userVideoAudio.video ? t('meeting:tooltips.stopVideo') : t('meeting:tooltips.startVideo')}
          aria-label={userVideoAudio.video ? t('meeting:controls.stopVideo') : t('meeting:controls.startVideo')}
        >
          <span className={styles.controlIcon}>{userVideoAudio.video ? '📹' : '🚫'}</span>
          <span className={styles.controlLabel}>{userVideoAudio.video ? t('meeting:controls.stopVideo') : t('meeting:controls.startVideo')}</span>
        </button>
        
        <button
          className={`${styles.controlBtn} ${styles.endCall}`}
          onClick={leaveMeeting}
          title={t('meeting:tooltips.leave')}
          aria-label={t('meeting:controls.endCall')}
        >
          <span className={styles.controlIcon}>📞</span>
          <span className={styles.controlLabel}>{t('meeting:controls.endCall')}</span>
        </button>
        
        <button
          className={`${styles.controlBtn} ${screenShare ? styles.active : ''}`}
          onClick={toggleScreenShare}
          disabled={isScreenShareLoading}
          title={isScreenShareLoading ? t('meeting:tooltips.startingShare') : (screenShare ? t('meeting:tooltips.stopShare') : t('meeting:tooltips.shareScreen'))}
          aria-label={t('meeting:controls.shareScreen')}
        >
          <span className={styles.controlIcon}>🖥️</span>
          <span className={styles.controlLabel}>
            {isScreenShareLoading ? t('meeting:controls.starting') : (screenShare ? t('meeting:controls.stopShare') : t('meeting:controls.shareScreen'))}
          </span>
        </button>

        <button
          type="button"
          className={`${styles.controlBtn} ${isHandRaised ? styles.handActive : ''}`}
          onClick={toggleRaiseHand}
          aria-pressed={isHandRaised}
          title={isHandRaised ? t('meeting:tooltips.lowerHand') : t('meeting:tooltips.raiseHand')}
          aria-label={isHandRaised ? t('meeting:controls.lowerHand') : t('meeting:controls.raiseHand')}
        >
          <span className={styles.controlIcon}>✋</span>
          <span className={styles.controlLabel}>{isHandRaised ? t('meeting:controls.lowerHand') : t('meeting:controls.raiseHand')}</span>
        </button>

        <button
          type="button"
          className={`${styles.controlBtn} ${showReactionPicker ? styles.active : ''}`}
          onClick={() => {
            setShowReactionPicker((prev) => !prev);
            setShowParticipants(false);
          }}
          aria-expanded={showReactionPicker}
          title={t('meeting:tooltips.reactions')}
          aria-label={t('meeting:controls.reactions')}
        >
          <span className={styles.controlIcon}>😊</span>
          <span className={styles.controlLabel}>{t('meeting:controls.reactions')}</span>
        </button>
        
        <button
          className={`${styles.controlBtn} ${showChat ? styles.active : ''}`}
          onClick={() => {
            setShowChat(!showChat);
            setShowReactionPicker(false);
          }}
          title={t('meeting:tooltips.toggleChat')}
          aria-label={t('meeting:controls.chat')}
        >
          <span className={styles.controlIcon}>💬</span>
          <span className={styles.controlLabel}>{t('meeting:controls.chat')}</span>
          {messages.length > 0 && !showChat && (
            <span className={styles.chatBadge}>{messages.length}</span>
          )}
        </button>
        
        <button
          className={`${styles.controlBtn} ${isTranscribing ? styles.active : ''} ${showTranscriptPanel ? styles.on : ''}`}
          onClick={isTranscribing ? stopTranscription : startTranscription}
          title={isTranscribing ? t('meeting:tooltips.stopTranscript') : t('meeting:tooltips.startTranscript')}
          aria-label={isTranscribing ? t('meeting:controls.stopTranscript') : t('meeting:controls.transcript')}
        >
          <span className={styles.controlIcon}>{isTranscribing ? '⏸️' : '📝'}</span>
          <span className={styles.controlLabel}>{isTranscribing ? t('meeting:controls.stopTranscript') : t('meeting:controls.transcript')}</span>
        </button>
        
        {transcriptSegments.length > 0 && (
          <button
            className={`${styles.controlBtn} ${showTranscriptPanel ? styles.active : ''}`}
            onClick={toggleTranscriptPanel}
            title={t('meeting:tooltips.viewTranscript')}
            aria-label={t('meeting:controls.viewTranscript')}
          >
            <span className={styles.controlIcon}>📄</span>
            <span className={styles.controlLabel}>{t('meeting:controls.viewTranscript')}</span>
            <span className={styles.chatBadge}>{transcriptSegments.length}</span>
          </button>
        )}
      </div>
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

const Video = React.memo(({ peer, peerID, index, displayName, isHandRaised, reactions }) => {
  const { t } = useTranslation('meeting');
  const ref = useRef();
  const [isConnected, setIsConnected] = useState(false);
  const streamSetRef = useRef(false);
  const [isRemoteScreen, setIsRemoteScreen] = useState(false);

  useEffect(() => {
    const videoElement = ref.current;
    let pcStream = null; // Stream containing all tracks from this peer connection
    
    // Build stream from RTCPeerConnection's receivers
    const buildStreamFromPeerConnection = () => {
      if (!peer._pc) return null;
      
      const receivers = peer._pc.getReceivers();
      const videoTracks = [];
      const audioTracks = [];
      
      receivers.forEach(receiver => {
        if (receiver.track) {
          if (receiver.track.kind === 'video') {
            videoTracks.push(receiver.track);
          } else if (receiver.track.kind === 'audio') {
            audioTracks.push(receiver.track);
          }
        }
      });
      
      console.log(`🏗️ Built stream for peer ${peerID}:`, {
        videoTracks: videoTracks.length,
        audioTracks: audioTracks.length,
      });
      
      if (videoTracks.length === 0 && audioTracks.length === 0) {
        return null;
      }
      
      // Create a new MediaStream with the collected tracks
      const stream = new MediaStream();
      videoTracks.forEach(track => stream.addTrack(track));
      audioTracks.forEach(track => stream.addTrack(track));
      
      return stream;
    };
    
    // Track event handler - fired when a track is added to the peer connection
    // This is called for replaceTrack operations where event.streams might be empty
    const handleTrack = (event) => {
      console.log(`📡 Track event from peer ${peerID}:`, {
        trackKind: event.track.kind,
        trackLabel: event.track.label,
        trackEnabled: event.track.enabled,
        trackReadyState: event.track.readyState,
        streamsCount: event.streams.length,
      });
      
      // If event.streams is provided and not empty, use it
      if (event.streams && event.streams.length > 0) {
        const stream = event.streams[0];
        console.log(`✅ Using stream from track event for peer ${peerID}`);
        pcStream = stream;
      } else {
        // If event.streams is empty (happens with replaceTrack), build stream from all receivers
        console.log(`⚠️ event.streams is empty, building stream from RTCPeerConnection receivers`);
        pcStream = buildStreamFromPeerConnection();
      }
      
      // Update video element with the stream
      if (pcStream && ref.current) {
        const videoTracks = pcStream.getVideoTracks();
        const audioTracks = pcStream.getAudioTracks();
        
        console.log(`🎬 Updating video element with stream containing:`, {
          videoTracks: videoTracks.length,
          audioTracks: audioTracks.length,
          videoTrackLabel: videoTracks[0]?.label,
        });
        
        if (ref.current.srcObject !== pcStream) {
          ref.current.srcObject = pcStream;
          streamSetRef.current = true;
          setIsConnected(true);
          ref.current.play?.().catch(() => {});
          console.log(`✅ Video element updated with stream for peer ${peerID}`);
        }
      }
    };
    
    // Track event handler to prevent multiple listeners
    const handleStream = (stream) => {
      const videoTracks = stream.getVideoTracks();
      const audioTracks = stream.getAudioTracks();
      console.log(`📹 Received stream from peer ${peerID}:`, {
        videoTracks: videoTracks.length,
        audioTracks: audioTracks.length,
        videoTrackLabel: videoTracks[0]?.label || 'none',
      });
      
      // Prevent duplicate stream assignment or overwriting an active track-attached stream
      if (streamSetRef.current && ref.current?.srcObject) {
        console.warn(`⚠️ Stream already set for peer ${peerID}, ignoring duplicate`);
        return;
      }
      
      if (ref.current) {
        // Detach prior reference cleanly without stopping shared receiver tracks
        if (ref.current.srcObject !== stream) {
          ref.current.srcObject = stream;
        }
        pcStream = stream; // Store for reference
        streamSetRef.current = true;
        setIsConnected(true);
        ref.current.play?.().catch(() => {});
        
        console.log(`✅ Stream set for peer ${peerID}`);
        
        // Try to identify if this is screen share
        const vLabel = (videoTracks[0]?.label || '').toLowerCase();
        if (vLabel.includes('screen') || vLabel.includes('display')) {
          setIsRemoteScreen(true);
          console.log(`🖥️ Detected screen share from participant ${index + 1}`);
        } else {
          setIsRemoteScreen(false);
        }
      }
    };

    const handleClose = () => {
      console.log(`❌ Peer connection closed: ${peerID}`);
      streamSetRef.current = false;
      setIsConnected(false);
    };

    const handleError = (err) => {
      console.error(`⚠️ Peer error for ${peerID}:`, err);
      streamSetRef.current = false;
    };

    // Add listeners
    peer.on('stream', handleStream);
    peer.on('close', handleClose);
    peer.on('error', handleError);
    
    // Listen for track events (fires when replaceTrack is called)
    if (peer._pc) {
      peer._pc.addEventListener('track', handleTrack);
    }

    // If stream already arrived before RemoteVideo mounted, attach immediately
    if (peer._remoteStreams && peer._remoteStreams[0]) {
      handleStream(peer._remoteStreams[0]);
    }

    return () => {
      // Remove listeners
      peer.off('stream', handleStream);
      peer.off('close', handleClose);
      peer.off('error', handleError);
      
      if (peer._pc) {
        peer._pc.removeEventListener('track', handleTrack);
      }

      // Cleanup video element without stopping remote receiver tracks prematurely
      if (videoElement && videoElement.srcObject) {
        videoElement.srcObject = null;
      }
      streamSetRef.current = false;
    };
  }, [peer, peerID, index]);

  return (
    <div className={`${styles.videoWrapper} ${isHandRaised ? styles.handRaisedCard : ''}`}>
      <video 
        ref={ref} 
        autoPlay 
        playsInline 
        muted={false}
        className={styles.video}
        onPlay={() => console.log(`▶️ Video playing for peer ${peerID}`)}
        onError={(e) => console.error(`🎥 Video error for peer ${peerID}:`, e)}
      />
      {!isConnected && (
        <div className={styles.connectingOverlay}>
          <div className={styles.spinner}></div>
          <span>{t('connectingPeer')}</span>
        </div>
      )}
      {isHandRaised && (
        <div className={styles.handBadgeOverlay} aria-label={t('statusHandRaised')}>
          <span aria-hidden="true">✋</span>
        </div>
      )}
      {reactions.length > 0 && (
        <div className={styles.reactionLayer} aria-hidden="true">
          {reactions.map((item) => (
            <span
              key={item.id}
              className={styles.floatingReaction}
              style={{ left: `${item.leftOffset}%` }}
            >
              {item.emoji}
            </span>
          ))}
        </div>
      )}
      <div className={styles.videoLabel}>
        <span className={styles.userName}>
          {isRemoteScreen
            ? `📺 ${displayName ? `${displayName} (${t('statusSharing')})` : t('participantScreenLabel', { index: index + 1 })}`
            : (displayName || t('participantLabel', { index: index + 1 }))}
        </span>
        {isHandRaised && <span className={`${styles.statusBadge} ${styles.handStatusBadge}`}>✋</span>}
      </div>
    </div>
  );
});

export default VideoMeet;
