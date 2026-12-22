import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Download, Mic, MicOff, Radio, Square, Video, VideoOff } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import type { SessionDetail } from '../types';

interface LiveSessionCredential {
  clientSecret: string;
  model: string;
}

interface LiveInterviewStatus {
  configured: boolean;
  message: string;
}

export function LiveInterviewPage() {
  const { id } = useParams<{ id: string }>();
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [session, setSession] = useState<SessionDetail | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [cameraOn, setCameraOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [recording, setRecording] = useState(false);
  const [aiConnected, setAiConnected] = useState(false);
  const [status, setStatus] = useState('Preparing live interview...');
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [configurationMessage, setConfigurationMessage] = useState('');

  useEffect(() => {
    if (!id) return;
    apiRequest<{ session: SessionDetail }>(`/api/sessions/${id}`, { bypassSimulatedFailure: true })
      .then((result) => setSession(result.session))
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Unable to load session.'));
  }, [id]);

  useEffect(() => {
    apiRequest<LiveInterviewStatus>('/api/live/interview/status', { bypassSimulatedFailure: true })
      .then((result) => {
        setAiConfigured(result.configured);
        setConfigurationMessage(result.message);
      })
      .catch(() => {
        setAiConfigured(false);
        setConfigurationMessage('OpenAI live interview is not configured. Set OPENAI_API_KEY on the server.');
      });
  }, []);

  useEffect(() => () => {
    peerRef.current?.close();
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const questions = session?.questions.filter((question) => !question.parentQuestionId).sort(
    (left, right) => left.orderIndex - right.orderIndex
  ) ?? [];
  const currentQuestion = questions[currentQuestionIndex];

  const startCamera = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraOn(true);
      setMicOn(stream.getAudioTracks().some((track) => track.readyState === 'live'));
    } catch {
      setError('Camera or microphone access was denied. Allow device access and try again.');
    }
  };

  const toggleMicrophone = () => {
    const tracks = streamRef.current?.getAudioTracks() ?? [];
    const next = !micOn;
    tracks.forEach((track) => { track.enabled = next; });
    setMicOn(next);
  };

  const toggleCamera = () => {
    const tracks = streamRef.current?.getVideoTracks() ?? [];
    const next = !cameraOn;
    tracks.forEach((track) => { track.enabled = next; });
    setCameraOn(next);
  };

  const startRecording = () => {
    if (!streamRef.current) return;
    chunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : 'video/webm';
    const recorder = new MediaRecorder(streamRef.current, { mimeType });
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.start(1000);
    recorderRef.current = recorder;
    setRecording(true);
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    setRecording(false);
  };

  const downloadRecording = () => {
    if (chunksRef.current.length === 0) return;
    const blob = new Blob(chunksRef.current, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `elevateiq-live-interview-${new Date().toISOString().replace(/[:.]/g, '-')}.webm`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const connectAi = async () => {
    if (!streamRef.current || !currentQuestion) {
      setError('Start your camera and wait for interview questions before connecting to AI.');
      return;
    }
    setError(null);
    setStatus('Creating secure OpenAI live session...');

    try {
      const credentials = await apiRequest<LiveSessionCredential>('/api/live/interview/session', {
        method: 'POST',
        body: JSON.stringify({
          voice: 'cedar',
          instructions: `You are an interview coach. Ask exactly this question and wait for the complete spoken answer: "${currentQuestion.prompt}". Give brief, neutral feedback only after the candidate says they are finished. Do not mention protected traits.`,
        }),
      });

      const peerConnection = new RTCPeerConnection();
      peerRef.current = peerConnection;
      streamRef.current.getAudioTracks().forEach((track) => peerConnection.addTrack(track, streamRef.current!));

      peerConnection.ontrack = (event) => {
        if (audioRef.current) audioRef.current.srcObject = event.streams[0];
      };

      const dataChannel = peerConnection.createDataChannel('oai-events');
      dataChannelRef.current = dataChannel;
      dataChannel.onopen = () => {
        dataChannel.send(JSON.stringify({
          type: 'session.update',
          session: {
            instructions: `Act as a professional interview interviewer. Ask only: "${currentQuestion.prompt}"`,
            voice: 'cedar',
            modalities: ['text', 'audio'],
            input_audio_transcription: { model: 'whisper-1' },
          },
        }));
        dataChannel.send(JSON.stringify({
          type: 'response.create',
          response: { modalities: ['text', 'audio'] },
        }));
      };
      dataChannel.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === 'response.audio_transcript.done' && message.transcript) {
            setTranscript(message.transcript);
          }
          if (message.type === 'conversation.item.input_audio_transcription.completed' && message.transcript) {
            setTranscript((previous) => `${previous}\nCandidate: ${message.transcript}`.trim());
          }
        } catch {
          // Ignore unrelated realtime event payloads.
        }
      };

      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);

      const response = await fetch(
        `https://api.openai.com/v1/realtime/calls?model=${encodeURIComponent(credentials.model)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${credentials.clientSecret}`,
            'Content-Type': 'application/sdp',
          },
          body: offer.sdp ?? '',
        }
      );
      if (!response.ok) throw new Error('OpenAI rejected the WebRTC connection.');

      await peerConnection.setRemoteDescription({
        type: 'answer',
        sdp: await response.text(),
      });
      setAiConnected(true);
      setStatus('AI interviewer connected');
    } catch (err) {
      setAiConnected(false);
      setStatus('Live interview unavailable');
      setError(err instanceof Error ? err.message : 'Could not connect to the AI interviewer.');
    }
  };

  const disconnectAi = () => {
    peerRef.current?.close();
    peerRef.current = null;
    dataChannelRef.current = null;
    setAiConnected(false);
    setStatus('AI interviewer disconnected');
  };

  const nextQuestion = () => {
    if (currentQuestionIndex >= questions.length - 1) return;
    disconnectAi();
    setCurrentQuestionIndex((index) => index + 1);
    setTranscript('');
    setStatus('Ready for the next question');
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link to={`/session/${id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-indigo-700">
          <ArrowLeft className="h-4 w-4" /> Back to session
        </Link>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${aiConnected ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
          <Radio className="h-3.5 w-3.5" /> {status}
        </span>
      </div>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</div>}
      {aiConfigured === false && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span className="font-semibold">{configurationMessage}</span>
          <span className="ml-2 text-amber-800">Add it to the server <code>.env</code> file, then restart the app.</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <div className="surface-card overflow-hidden">
            <div className="relative aspect-video bg-slate-950">
              <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
              {!cameraOn && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-300">
                  <VideoOff className="h-10 w-10" />
                  <p className="mt-2 text-sm">Camera is off</p>
                </div>
              )}
              {recording && (
                <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-white">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-white" /> Recording
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 p-3">
              <button type="button" onClick={cameraOn ? toggleCamera : startCamera} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                {cameraOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />} {cameraOn ? 'Turn Off' : 'Start Camera'}
              </button>
              <button type="button" onClick={toggleMicrophone} disabled={!streamRef.current} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                {micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />} {micOn ? 'Mute' : 'Unmute'}
              </button>
              <button type="button" onClick={recording ? stopRecording : startRecording} disabled={!cameraOn} className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${recording ? 'bg-rose-600 text-white' : 'border border-slate-200 text-slate-700 hover:bg-slate-50'} disabled:opacity-50`}>
                {recording ? <Square className="h-4 w-4" /> : <Radio className="h-4 w-4" />} {recording ? 'Stop Recording' : 'Record'}
              </button>
              <button type="button" onClick={downloadRecording} disabled={chunksRef.current.length === 0} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                <Download className="h-4 w-4" /> Download
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-4">
          <div className="surface-card p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Question {questions.length ? currentQuestionIndex + 1 : 0} of {questions.length}
            </p>
            <AnimatePresence mode="wait">
              {currentQuestion && (
                <motion.h1 key={currentQuestion.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3 text-lg font-bold leading-snug text-slate-900">
                  {currentQuestion.prompt}
                </motion.h1>
              )}
            </AnimatePresence>
            <div className="mt-4 flex flex-col gap-2">
              {!aiConnected ? (
                <button type="button" onClick={connectAi} disabled={!cameraOn || !currentQuestion || aiConfigured !== true} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
                  Start AI Interview
                </button>
              ) : (
                <button type="button" onClick={disconnectAi} className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">
                  Disconnect AI
                </button>
              )}
              {aiConnected && currentQuestionIndex < questions.length - 1 && (
                <button type="button" onClick={nextQuestion} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                  Next Question
                </button>
              )}
            </div>
          </div>

          <div className="surface-card p-5">
            <h2 className="text-sm font-bold text-slate-900">Live Transcript</h2>
            <p className="mt-2 max-h-52 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
              {transcript || 'The AI interviewer and your speech transcript will appear here.'}
            </p>
          </div>
        </div>
      </div>
      <audio ref={audioRef} autoPlay />
    </div>
  );
}
